use std::collections::HashMap;
use std::fs;
use std::path::{Path, PathBuf};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

use rayon::prelude::*;
use walkdir::WalkDir;

use crate::models::{
    CleanupItem, ExplorerEntry, ExplorerReport, LargeDirEntry, LargeFileEntry, LargeItemsReport,
    RecentDirSummary, RecentFileEntry, RecentGrowthReport, SafetyLevel,
};
use crate::safety::is_protected_path;

#[cfg(unix)]
use std::os::unix::fs::MetadataExt;

pub fn metadata_physical_size(meta: &fs::Metadata) -> u64 {
    #[cfg(unix)]
    {
        // Use actual allocated 512-byte disk blocks when non-zero (handles sparse files like .qcow2 accurately)
        let allocated = meta.blocks().saturating_mul(512);
        if allocated > 0 || meta.len() == 0 {
            allocated
        } else {
            meta.len()
        }
    }
    #[cfg(not(unix))]
    {
        meta.len()
    }
}

pub fn metadata_modified_epoch(meta: &fs::Metadata) -> u64 {
    meta.modified()
        .ok()
        .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
        .map(|d| d.as_secs())
        .unwrap_or(0)
}

#[cfg(unix)]
fn is_same_device(meta: &fs::Metadata, root_dev: u64) -> bool {
    meta.dev() == root_dev
}

fn is_virtual_excluded_path(path: &Path) -> bool {
    let s = path.to_string_lossy();
    s.contains("/Library/Developer/CoreDevice/DeviceFS")
        || s.starts_with("/dev")
        || s.starts_with("/Volumes")
}

/// Computes physical disk usage `(bytes, file_count)` of a file or directory,
/// strictly staying on a single filesystem (`st_dev`) so virtual mounts like
/// macOS `CoreDevice/DeviceFS` are never traversed.
pub fn entry_size_single_fs(path: &Path) -> (u64, u64) {
    if is_virtual_excluded_path(path) {
        return (0, 0);
    }
    let meta = match fs::symlink_metadata(path) {
        Ok(m) => m,
        Err(_) => return (0, 0),
    };

    if !meta.is_dir() {
        return (metadata_physical_size(&meta), 1);
    }

    #[cfg(unix)]
    let root_dev = meta.dev();

    let children: Vec<PathBuf> = match fs::read_dir(path) {
        Ok(rd) => rd.filter_map(|e| e.ok().map(|entry| entry.path())).collect(),
        Err(_) => return (0, 0),
    };

    children
        .par_iter()
        .map(|child| {
            if is_virtual_excluded_path(child) {
                return (0u64, 0u64);
            }
            let cmeta = match fs::symlink_metadata(child) {
                Ok(m) => m,
                Err(_) => return (0, 0),
            };
            #[cfg(unix)]
            if !is_same_device(&cmeta, root_dev) {
                return (0, 0);
            }
            if !cmeta.is_dir() {
                return (metadata_physical_size(&cmeta), 1);
            }

            let mut bytes = 0u64;
            let mut files = 0u64;
            let walker = WalkDir::new(child)
                .same_file_system(true)
                .follow_links(false)
                .into_iter()
                .filter_entry(|e| !is_virtual_excluded_path(e.path()));

            for entry in walker.filter_map(|e| e.ok()) {
                if entry.file_type().is_file() {
                    if let Ok(m) = entry.metadata() {
                        bytes = bytes.saturating_add(metadata_physical_size(&m));
                        files = files.saturating_add(1);
                    }
                }
            }
            (bytes, files)
        })
        .reduce(|| (0, 0), |a, b| (a.0.saturating_add(b.0), a.1.saturating_add(b.1)))
}

pub fn scan_directory_children(dir: &Path, include_hidden: bool) -> Result<ExplorerReport, String> {
    let started = Instant::now();
    let canonical = dir.to_path_buf();
    if !canonical.exists() || !canonical.is_dir() {
        return Err(format!("目录不存在或不可访问: {}", canonical.display()));
    }

    #[cfg(unix)]
    let root_dev = fs::symlink_metadata(&canonical)
        .map(|m| m.dev())
        .map_err(|e| e.to_string())?;

    let raw_children: Vec<PathBuf> = fs::read_dir(&canonical)
        .map_err(|e| format!("无法读取目录 {}: {}", canonical.display(), e))?
        .filter_map(|e| e.ok().map(|entry| entry.path()))
        .collect();

    let mut entries: Vec<ExplorerEntry> = raw_children
        .par_iter()
        .filter_map(|child| {
            let name = child.file_name()?.to_string_lossy().to_string();
            let is_hidden = name.starts_with('.');
            if !include_hidden && is_hidden {
                return None;
            }
            if is_virtual_excluded_path(child) {
                return None;
            }
            let meta = fs::symlink_metadata(child).ok()?;
            #[cfg(unix)]
            if !is_same_device(&meta, root_dev) {
                return None;
            }

            let is_dir = meta.is_dir();
            let modified_at_epoch = metadata_modified_epoch(&meta);
            let (size_bytes, file_count) = if is_dir {
                entry_size_single_fs(child)
            } else {
                (metadata_physical_size(&meta), 1)
            };

            Some(ExplorerEntry {
                name,
                path: child.to_string_lossy().to_string(),
                size_bytes,
                file_count,
                is_dir,
                is_hidden,
                modified_at_epoch,
                protected: is_protected_path(child),
            })
        })
        .collect();

    entries.sort_by(|a, b| b.size_bytes.cmp(&a.size_bytes));
    let total_bytes: u64 = entries.iter().map(|e| e.size_bytes).sum();
    let parent_path = canonical.parent().map(|p| p.to_string_lossy().to_string());

    Ok(ExplorerReport {
        current_path: canonical.to_string_lossy().to_string(),
        parent_path,
        total_bytes,
        entries,
        duration_ms: started.elapsed().as_millis() as u64,
    })
}

pub fn scan_recent_growth(
    root: &Path,
    hours: u64,
    min_size_bytes: u64,
    swap_recent_bytes: u64,
    swap_recent_files: usize,
) -> RecentGrowthReport {
    let started = Instant::now();
    let cutoff = SystemTime::now()
        .checked_sub(Duration::from_secs(hours.saturating_mul(3600)))
        .unwrap_or(UNIX_EPOCH);

    let top_entries: Vec<PathBuf> = fs::read_dir(root)
        .ok()
        .map(|rd| rd.filter_map(|e| e.ok().map(|entry| entry.path())).collect())
        .unwrap_or_default();

    #[cfg(unix)]
    let root_dev = fs::symlink_metadata(root).map(|m| m.dev()).ok();

    let mut files: Vec<RecentFileEntry> = top_entries
        .par_iter()
        .flat_map(|top| {
            if is_virtual_excluded_path(top) {
                return Vec::new();
            }
            if let Ok(m) = fs::symlink_metadata(top) {
                #[cfg(unix)]
                if let Some(rdev) = root_dev {
                    if !is_same_device(&m, rdev) {
                        return Vec::new();
                    }
                }
            } else {
                return Vec::new();
            }

            let mut found = Vec::new();
            let walker = WalkDir::new(top)
                .same_file_system(true)
                .follow_links(false)
                .into_iter()
                .filter_entry(|e| {
                    let name = e.file_name().to_string_lossy();
                    name != ".git" && !is_virtual_excluded_path(e.path())
                });

            for entry in walker.filter_map(|e| e.ok()) {
                if !entry.file_type().is_file() {
                    continue;
                }
                let meta = match entry.metadata() {
                    Ok(m) => m,
                    Err(_) => continue,
                };
                let modified = match meta.modified() {
                    Ok(t) => t,
                    Err(_) => continue,
                };
                if modified < cutoff {
                    continue;
                }
                let size_bytes = metadata_physical_size(&meta);
                if size_bytes < min_size_bytes {
                    continue;
                }
                let path = entry.path();
                let name = entry.file_name().to_string_lossy().to_string();
                let parent_dir = path
                    .parent()
                    .map(|p| p.to_string_lossy().to_string())
                    .unwrap_or_default();
                found.push(RecentFileEntry {
                    name,
                    path: path.to_string_lossy().to_string(),
                    parent_dir,
                    size_bytes,
                    modified_at_epoch: metadata_modified_epoch(&meta),
                });
            }
            found
        })
        .collect();

    files.sort_by(|a, b| b.size_bytes.cmp(&a.size_bytes));
    let total_bytes: u64 = files.iter().map(|f| f.size_bytes).sum();

    // Aggregate by meaningful group path (up to 3 path segments under root)
    let mut dir_map: HashMap<String, RecentDirSummary> = HashMap::new();
    for f in &files {
        let fpath = Path::new(&f.path);
        let group_path = if let Ok(rel) = fpath.strip_prefix(root) {
            let comps: Vec<_> = rel.components().collect();
            let depth = comps.len().saturating_sub(1).clamp(1, 3);
            let mut acc = root.to_path_buf();
            for c in comps.iter().take(depth) {
                acc.push(c.as_os_str());
            }
            acc
        } else {
            PathBuf::from(&f.parent_dir)
        };
        let key = group_path.to_string_lossy().to_string();
        let display_name = group_path
            .strip_prefix(root)
            .ok()
            .map(|r| format!("~/{}", r.to_string_lossy()))
            .unwrap_or_else(|| key.clone());

        let entry = dir_map.entry(key.clone()).or_insert(RecentDirSummary {
            name: display_name,
            path: key,
            total_bytes: 0,
            file_count: 0,
            latest_modified_at_epoch: 0,
        });
        entry.total_bytes = entry.total_bytes.saturating_add(f.size_bytes);
        entry.file_count += 1;
        if f.modified_at_epoch > entry.latest_modified_at_epoch {
            entry.latest_modified_at_epoch = f.modified_at_epoch;
        }
    }

    let mut top_dirs: Vec<RecentDirSummary> = dir_map.into_values().collect();
    top_dirs.sort_by(|a, b| b.total_bytes.cmp(&a.total_bytes));
    top_dirs.truncate(20);
    files.truncate(150);

    RecentGrowthReport {
        root_path: root.to_string_lossy().to_string(),
        hours,
        min_size_bytes,
        total_bytes,
        files,
        top_dirs,
        swap_recent_bytes,
        swap_recent_files,
        duration_ms: started.elapsed().as_millis() as u64,
    }
}

/// Scans developer workspace roots for heavy regenerable build artifacts:
/// Rust `target/`, Node `node_modules/`, Gradle/Xcode `build/`, `.gradle/`, CocoaPods `Pods/`.
pub fn scan_project_build_artifacts(roots: &[PathBuf]) -> Vec<CleanupItem> {
    const MIN_ARTIFACT_BYTES: u64 = 50 * 1024 * 1024; // 50 MB

    let mut candidates: Vec<(PathBuf, &'static str, &'static str, SafetyLevel, Option<String>)> =
        Vec::new();

    for root in roots {
        if !root.exists() || !root.is_dir() {
            continue;
        }
        let mut walker = WalkDir::new(root)
            .same_file_system(true)
            .follow_links(false)
            .max_depth(5)
            .into_iter();

        while let Some(Ok(entry)) = walker.next() {
            if !entry.file_type().is_dir() {
                continue;
            }
            let path = entry.path();
            if is_virtual_excluded_path(path) {
                walker.skip_current_dir();
                continue;
            }
            let name = entry.file_name().to_string_lossy();
            if name == ".git" || name == ".hg" || name == ".svn" {
                walker.skip_current_dir();
                continue;
            }

            let parent = match path.parent() {
                Some(p) => p,
                None => continue,
            };

            if name == "target" && parent.join("Cargo.toml").exists() {
                candidates.push((
                    path.to_path_buf(),
                    "Rust 编译产物 (target)",
                    "Cargo 编译中间文件，删后源码不受影响，下次 cargo build 会重新编译",
                    SafetyLevel::Safe,
                    None,
                ));
                walker.skip_current_dir();
                continue;
            }

            if name == "node_modules" && parent.join("package.json").exists() {
                candidates.push((
                    path.to_path_buf(),
                    "Node 依赖目录 (node_modules)",
                    "前端依赖缓存目录，删后可通过 pnpm/npm/yarn install 恢复",
                    SafetyLevel::Caution,
                    None,
                ));
                walker.skip_current_dir();
                continue;
            }

            if name == "Pods" && parent.join("Podfile").exists() {
                candidates.push((
                    path.to_path_buf(),
                    "CocoaPods 依赖 (Pods)",
                    "iOS 第三方依赖目录，删后可通过 pod install 恢复",
                    SafetyLevel::Caution,
                    None,
                ));
                walker.skip_current_dir();
                continue;
            }

            if name == ".gradle"
                && (parent.join("build.gradle").exists()
                    || parent.join("build.gradle.kts").exists()
                    || parent.join("settings.gradle").exists()
                    || parent.join("settings.gradle.kts").exists())
            {
                candidates.push((
                    path.to_path_buf(),
                    "项目级 Gradle 缓存 (.gradle)",
                    "单个项目的 Gradle 构建元数据缓存，删后下次构建自动重建",
                    SafetyLevel::Safe,
                    None,
                ));
                walker.skip_current_dir();
                continue;
            }

            if name == "build" {
                let is_gradle_or_flutter = parent.join("build.gradle").exists()
                    || parent.join("build.gradle.kts").exists()
                    || parent.join("settings.gradle").exists()
                    || parent.join("settings.gradle.kts").exists()
                    || parent.join("pubspec.yaml").exists();

                let has_xcode_project = fs::read_dir(parent)
                    .ok()
                    .map(|rd| {
                        rd.filter_map(|e| e.ok()).any(|e| {
                            let n = e.file_name().to_string_lossy().to_string();
                            n.ends_with(".xcodeproj") || n.ends_with(".xcworkspace")
                        })
                    })
                    .unwrap_or(false);

                if is_gradle_or_flutter || has_xcode_project {
                    // Smart safety check: inspect if build/ contains release archives (.xcarchive / ipa*)
                    let mut has_release_artifacts = false;
                    let mut derived_data_subdirs = Vec::new();
                    if let Ok(rd) = fs::read_dir(path) {
                        for child in rd.filter_map(|e| e.ok()) {
                            let cname = child.file_name().to_string_lossy().to_string();
                            if cname.ends_with(".xcarchive")
                                || cname.ends_with(".ipa")
                                || cname.starts_with("ipa")
                                || cname.ends_with(".apk")
                                || cname.ends_with(".aab")
                            {
                                has_release_artifacts = true;
                            }
                            if cname.starts_with("DerivedData") && child.path().is_dir() {
                                derived_data_subdirs.push(child.path());
                            }
                        }
                    }

                    if has_release_artifacts {
                        // Surface inner DerivedData* safely instead of blindly deleting .xcarchive / ipa
                        for dd in derived_data_subdirs {
                            candidates.push((
                                dd,
                                "项目内 Xcode DerivedData 缓存",
                                "纯 Xcode 构建中间缓存（已自动避开同目录下的 .xcarchive / ipa 成品包）",
                                SafetyLevel::Safe,
                                None,
                            ));
                        }
                        candidates.push((
                            path.to_path_buf(),
                            "项目构建目录 (build)",
                            "包含编译中间产物，但检测到内部存有归档或导出包",
                            SafetyLevel::Caution,
                            Some("检测到目录内包含 .xcarchive / ipa / apk 等导出成品，建议先在 Finder 确认后再清理".to_string()),
                        ));
                    } else {
                        candidates.push((
                            path.to_path_buf(),
                            "项目构建产物 (build)",
                            "Android / Flutter / Xcode 编译中间输出，删后下次编译自动重建",
                            SafetyLevel::Safe,
                            None,
                        ));
                    }
                    walker.skip_current_dir();
                }
            }
        }
    }

    let mut items: Vec<CleanupItem> = candidates
        .into_par_iter()
        .filter_map(|(path, subcategory, impact, safety, warning_note)| {
            let (size_bytes, file_count) = entry_size_single_fs(&path);
            if size_bytes < MIN_ARTIFACT_BYTES {
                return None;
            }
            let modified_at_epoch = fs::symlink_metadata(&path)
                .map(|m| metadata_modified_epoch(&m))
                .unwrap_or(0);

            let project_name = path
                .parent()
                .and_then(|p| p.file_name())
                .map(|n| n.to_string_lossy().to_string())
                .unwrap_or_else(|| "project".to_string());
            let dir_name = path
                .file_name()
                .map(|n| n.to_string_lossy().to_string())
                .unwrap_or_default();

            Some(CleanupItem {
                id: format!("dev-artifact:{}", path.to_string_lossy()),
                name: format!("{} / {}", project_name, dir_name),
                category: "项目构建产物".to_string(),
                subcategory: subcategory.to_string(),
                path: path.to_string_lossy().to_string(),
                size_bytes,
                file_count,
                safety,
                description: format!("位于 {}", path.parent().map(|p| p.display().to_string()).unwrap_or_default()),
                impact: impact.to_string(),
                default_selected: safety == SafetyLevel::Safe && warning_note.is_none(),
                modified_at_epoch,
                warning_note,
            })
        })
        .collect();

    items.sort_by(|a, b| b.size_bytes.cmp(&a.size_bytes));
    items
}

fn classify_file_category(ext: &str, name_lower: &str) -> &'static str {
    match ext {
        "dmg" | "pkg" | "iso" | "ipa" | "apk" | "apks" | "aab" | "msi" | "exe" | "deb" | "rpm" => {
            "安装包与镜像"
        }
        "zip" | "tar" | "gz" | "tgz" | "bz2" | "xz" | "7z" | "rar" | "zst" => "压缩归档",
        "mp4" | "mov" | "mkv" | "avi" | "webm" | "flv" | "mp3" | "wav" | "flac" | "psd"
        | "raw" | "heic" | "png" | "jpg" | "jpeg" => "视频与媒体",
        "qcow2" | "vmdk" | "vhdx" | "vdi" | "img" | "a" | "rlib" | "dylib" | "so" | "dll"
        | "jar" | "aar" | "dex" | "wasm" | "o" | "pdb" | "dsym" => "开发与虚拟磁盘",
        "log" | "hprof" | "dmp" | "crash" | "ips" | "trace" | "perfetto-trace" => "日志与转储",
        "sqlite" | "sqlite3" | "db" | "db-wal" | "parquet" | "csv" | "json" | "jsonl" => {
            "数据与数据库"
        }
        _ => {
            if name_lower.contains(".log.") || name_lower.starts_with("swapfile") {
                "日志与转储"
            } else {
                "其他"
            }
        }
    }
}

/// Single-pass parallel scan to locate both large files and hotspot large folders
/// while strictly staying on a single filesystem (`st_dev`) and avoiding virtual mounts.
pub fn scan_large_items(root: &Path, min_size_bytes: u64) -> Result<LargeItemsReport, String> {
    let started = Instant::now();
    if !root.exists() || !root.is_dir() {
        return Err(format!("扫描目录不存在或不可访问: {}", root.display()));
    }

    #[cfg(unix)]
    let root_dev = fs::symlink_metadata(root)
        .map(|m| m.dev())
        .map_err(|e| e.to_string())?;

    let top_entries: Vec<PathBuf> = fs::read_dir(root)
        .map_err(|e| format!("无法读取目录 {}: {}", root.display(), e))?
        .filter_map(|e| e.ok().map(|entry| entry.path()))
        .collect();

    const MAX_DIR_DEPTH: usize = 4;

    let partial_results: Vec<(Vec<LargeFileEntry>, HashMap<PathBuf, (u64, u64)>, u64)> = top_entries
        .par_iter()
        .map(|top| {
            let mut local_files: Vec<LargeFileEntry> = Vec::new();
            let mut local_dirs: HashMap<PathBuf, (u64, u64)> = HashMap::new();
            let mut scanned_count = 0u64;

            if is_virtual_excluded_path(top) {
                return (local_files, local_dirs, 0);
            }
            let top_meta = match fs::symlink_metadata(top) {
                Ok(m) => m,
                Err(_) => return (local_files, local_dirs, 0),
            };
            #[cfg(unix)]
            if !is_same_device(&top_meta, root_dev) {
                return (local_files, local_dirs, 0);
            }

            if !top_meta.is_dir() {
                let sz = metadata_physical_size(&top_meta);
                scanned_count = 1;
                if sz >= min_size_bytes {
                    let name = top
                        .file_name()
                        .map(|n| n.to_string_lossy().to_string())
                        .unwrap_or_default();
                    let ext = top
                        .extension()
                        .map(|e| e.to_string_lossy().to_lowercase())
                        .unwrap_or_default();
                    let cat = classify_file_category(&ext, &name.to_lowercase()).to_string();
                    local_files.push(LargeFileEntry {
                        name,
                        path: top.to_string_lossy().to_string(),
                        parent_dir: root.to_string_lossy().to_string(),
                        size_bytes: sz,
                        modified_at_epoch: metadata_modified_epoch(&top_meta),
                        extension: ext,
                        file_category: cat,
                        protected: is_protected_path(top),
                    });
                }
                return (local_files, local_dirs, scanned_count);
            }

            let walker = WalkDir::new(top)
                .same_file_system(true)
                .follow_links(false)
                .into_iter()
                .filter_entry(|e| !is_virtual_excluded_path(e.path()));

            for entry in walker.filter_map(|e| e.ok()) {
                if !entry.file_type().is_file() {
                    continue;
                }
                let meta = match entry.metadata() {
                    Ok(m) => m,
                    Err(_) => continue,
                };
                let sz = metadata_physical_size(&meta);
                scanned_count = scanned_count.saturating_add(1);

                let fpath = entry.path();
                if sz >= min_size_bytes {
                    let name = entry.file_name().to_string_lossy().to_string();
                    let ext = fpath
                        .extension()
                        .map(|e| e.to_string_lossy().to_lowercase())
                        .unwrap_or_default();
                    let cat = classify_file_category(&ext, &name.to_lowercase()).to_string();
                    let parent_dir = fpath
                        .parent()
                        .map(|p| p.to_string_lossy().to_string())
                        .unwrap_or_default();
                    local_files.push(LargeFileEntry {
                        name,
                        path: fpath.to_string_lossy().to_string(),
                        parent_dir,
                        size_bytes: sz,
                        modified_at_epoch: metadata_modified_epoch(&meta),
                        extension: ext,
                        file_category: cat,
                        protected: is_protected_path(fpath),
                    });
                }

                // Accumulate size into ancestor directories up to MAX_DIR_DEPTH under root
                if let Ok(rel) = fpath.strip_prefix(root) {
                    let comps: Vec<_> = rel.components().collect();
                    // Exclude the file itself; accumulate depths 1..=MAX_DIR_DEPTH
                    let dir_depth = comps.len().saturating_sub(1).min(MAX_DIR_DEPTH);
                    let mut acc = root.to_path_buf();
                    for comp in comps.iter().take(dir_depth) {
                        acc.push(comp.as_os_str());
                        let slot = local_dirs.entry(acc.clone()).or_insert((0, 0));
                        slot.0 = slot.0.saturating_add(sz);
                        slot.1 = slot.1.saturating_add(1);
                    }
                }
            }

            (local_files, local_dirs, scanned_count)
        })
        .collect();

    let mut large_files: Vec<LargeFileEntry> = Vec::new();
    let mut all_dirs: HashMap<PathBuf, (u64, u64)> = HashMap::new();
    let mut total_scanned_files = 0u64;

    for (files, dirs_map, count) in partial_results {
        large_files.extend(files);
        total_scanned_files = total_scanned_files.saturating_add(count);
        for (p, (sz, cnt)) in dirs_map {
            let slot = all_dirs.entry(p).or_insert((0, 0));
            slot.0 = slot.0.saturating_add(sz);
            slot.1 = slot.1.saturating_add(cnt);
        }
    }

    large_files.sort_by(|a, b| b.size_bytes.cmp(&a.size_bytes));
    let total_large_files_bytes: u64 = large_files.iter().map(|f| f.size_bytes).sum();
    large_files.truncate(200);

    // Filter large dirs: keep dirs >= min_size_bytes, skip protected roots (e.g. ~/Documents, ~/Library)
    // and skip wrapper parent dirs when a single child dir accounts for >= 95% of its size.
    let eligible_dirs: HashMap<PathBuf, (u64, u64)> = all_dirs
        .into_iter()
        .filter(|(p, (sz, _))| *sz >= min_size_bytes && !is_protected_path(p))
        .collect();

    let mut max_child_size: HashMap<PathBuf, u64> = HashMap::new();
    for (p, (sz, _)) in &eligible_dirs {
        if let Some(parent) = p.parent() {
            let entry = max_child_size.entry(parent.to_path_buf()).or_insert(0);
            if *sz > *entry {
                *entry = *sz;
            }
        }
    }

    let mut large_dirs: Vec<LargeDirEntry> = eligible_dirs
        .into_iter()
        .filter(|(p, (sz, _))| {
            if let Some(&child_sz) = max_child_size.get(p) {
                // Skip pure pass-through wrapper directory when one child already holds >= 95%
                child_sz < sz.saturating_mul(95) / 100
            } else {
                true
            }
        })
        .map(|(p, (sz, cnt))| {
            let name = p
                .file_name()
                .map(|n| n.to_string_lossy().to_string())
                .unwrap_or_default();
            let parent_dir = p
                .parent()
                .map(|parent| parent.to_string_lossy().to_string())
                .unwrap_or_default();
            let depth = p
                .strip_prefix(root)
                .map(|rel| rel.components().count())
                .unwrap_or(1);
            let modified_at_epoch = fs::symlink_metadata(&p)
                .map(|m| metadata_modified_epoch(&m))
                .unwrap_or(0);
            LargeDirEntry {
                name,
                path: p.to_string_lossy().to_string(),
                parent_dir,
                size_bytes: sz,
                file_count: cnt,
                modified_at_epoch,
                depth,
                protected: false,
            }
        })
        .collect();

    large_dirs.sort_by(|a, b| b.size_bytes.cmp(&a.size_bytes));
    large_dirs.truncate(120);

    Ok(LargeItemsReport {
        root_path: root.to_string_lossy().to_string(),
        min_size_bytes,
        large_files,
        large_dirs,
        total_large_files_bytes,
        total_scanned_files,
        duration_ms: started.elapsed().as_millis() as u64,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn scan_large_items_finds_large_files_and_dedups_wrapper_dirs() {
        let stamp = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap()
            .as_nanos();
        let root = std::env::temp_dir().join(format!("disk_sweep_large_test_{}", stamp));
        let nested = root.join("wrapper").join("heavy_leaf");
        fs::create_dir_all(&nested).unwrap();
        let big_file = nested.join("video.mp4");
        fs::write(&big_file, vec![1u8; 256 * 1024]).unwrap();

        let report = scan_large_items(&root, 100 * 1024).unwrap();
        assert_eq!(report.large_files.len(), 1);
        assert_eq!(report.large_files[0].name, "video.mp4");
        assert_eq!(report.large_files[0].file_category, "视频与媒体");
        // wrapper should be deduplicated in favor of heavy_leaf
        assert_eq!(report.large_dirs.len(), 1);
        assert_eq!(report.large_dirs[0].name, "heavy_leaf");

        let _ = fs::remove_dir_all(&root);
    }
}
