use std::collections::HashSet;
use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

use rayon::prelude::*;

use crate::models::{
    CleanupItem, DevScanReport, DiskOverview, SafetyLevel, SwapDiagnostics, VirtualMountInfo,
    VolumeInfo,
};
use crate::platform::PlatformProvider;
use crate::scanner::{
    entry_size_single_fs, metadata_modified_epoch, metadata_physical_size,
    scan_project_build_artifacts,
};

pub struct MacOsPlatform;

struct RuleSpec {
    name: &'static str,
    category: &'static str,
    subcategory: &'static str,
    rel_path: &'static str,
    safety: SafetyLevel,
    description: &'static str,
    impact: &'static str,
    default_selected: bool,
    min_bytes: u64,
}

const SMART_RULES: &[RuleSpec] = &[
    RuleSpec {
        name: "用户应用日志 (~/Library/Logs)",
        category: "系统与日志",
        subcategory: "运行日志",
        rel_path: "Library/Logs",
        safety: SafetyLevel::Safe,
        description: "macOS 应用运行产生的历史文本日志",
        impact: "纯日志文件，删除后不影响应用正常运行",
        default_selected: true,
        min_bytes: 5 * 1024 * 1024,
    },
    RuleSpec {
        name: "Chrome 浏览器缓存",
        category: "应用缓存",
        subcategory: "浏览器缓存",
        rel_path: "Library/Caches/Google/Chrome",
        safety: SafetyLevel::Safe,
        description: "Google Chrome 网页资源与媒体缓存",
        impact: "不清除书签、密码和登录状态，仅下次打开网页重新缓存静态资源",
        default_selected: true,
        min_bytes: 20 * 1024 * 1024,
    },
    RuleSpec {
        name: "VS Code 自动更新残留 (ShipIt)",
        category: "更新残留",
        subcategory: "安装包残留",
        rel_path: "Library/Caches/com.microsoft.VSCode.ShipIt",
        safety: SafetyLevel::Safe,
        description: "VS Code 历史升级时下载并遗留的更新包",
        impact: "纯更新残留文件，可安全清理",
        default_selected: true,
        min_bytes: 10 * 1024 * 1024,
    },
    RuleSpec {
        name: "飞书更新缓存 (update.noindex)",
        category: "更新残留",
        subcategory: "安装包残留",
        rel_path: "Library/Application Support/LarkShell/update/update.noindex",
        safety: SafetyLevel::Safe,
        description: "飞书客户端下载的静默更新包缓存",
        impact: "不影响聊天记录和登录状态",
        default_selected: true,
        min_bytes: 20 * 1024 * 1024,
    },
    RuleSpec {
        name: "飞书未完成更新包 (update_downloading)",
        category: "更新残留",
        subcategory: "安装包残留",
        rel_path: "Library/Application Support/LarkShell/update/update_downloading",
        safety: SafetyLevel::Safe,
        description: "飞书下载中的临时更新文件",
        impact: "不影响聊天记录和客户端运行",
        default_selected: true,
        min_bytes: 10 * 1024 * 1024,
    },
    RuleSpec {
        name: "SwiftPM 包缓存",
        category: "包管理器缓存",
        subcategory: "Swift",
        rel_path: "Library/Caches/org.swift.swiftpm",
        safety: SafetyLevel::Safe,
        description: "Swift Package Manager 下载的依赖镜像缓存",
        impact: "下次 Xcode/Swift 解析依赖时自动重新拉取",
        default_selected: true,
        min_bytes: 20 * 1024 * 1024,
    },
    RuleSpec {
        name: "Homebrew 下载缓存",
        category: "包管理器缓存",
        subcategory: "Homebrew",
        rel_path: "Library/Caches/Homebrew",
        safety: SafetyLevel::Safe,
        description: "brew install 留下的安装包归档缓存",
        impact: "不影响已安装软件",
        default_selected: true,
        min_bytes: 10 * 1024 * 1024,
    },
    RuleSpec {
        name: "pip 下载缓存",
        category: "包管理器缓存",
        subcategory: "Python",
        rel_path: "Library/Caches/pip",
        safety: SafetyLevel::Safe,
        description: "Python pip 下载的 wheel 与源码包缓存",
        impact: "不影响已安装的 Python 虚拟环境",
        default_selected: true,
        min_bytes: 10 * 1024 * 1024,
    },
    RuleSpec {
        name: "uv 包缓存 (~/.cache/uv)",
        category: "包管理器缓存",
        subcategory: "Python",
        rel_path: ".cache/uv",
        safety: SafetyLevel::Safe,
        description: "Astral uv 工具链的全局包缓存",
        impact: "删后下次执行 uv 会按需重新下载",
        default_selected: true,
        min_bytes: 20 * 1024 * 1024,
    },
    RuleSpec {
        name: "npm 全局缓存 (~/.npm)",
        category: "包管理器缓存",
        subcategory: "Node.js",
        rel_path: ".npm",
        safety: SafetyLevel::Safe,
        description: "npm 包下载缓存",
        impact: "删后下次 npm install 会重新下载",
        default_selected: true,
        min_bytes: 20 * 1024 * 1024,
    },
    RuleSpec {
        name: "JetBrains IDE 缓存",
        category: "应用缓存",
        subcategory: "IDE 索引缓存",
        rel_path: "Library/Caches/JetBrains",
        safety: SafetyLevel::Caution,
        description: "IntelliJ IDEA / PyCharm 等 IDE 的索引与历史缓存",
        impact: "删除后下次打开 IDE 需要重新构建项目索引（约数分钟）",
        default_selected: false,
        min_bytes: 100 * 1024 * 1024,
    },
    RuleSpec {
        name: "Android Studio 缓存",
        category: "应用缓存",
        subcategory: "IDE 索引缓存",
        rel_path: "Library/Caches/Google",
        safety: SafetyLevel::Caution,
        description: "包含 Android Studio 索引缓存及 Google 应用缓存",
        impact: "删除后下次打开 Android Studio 需重建索引（不含项目源码与 SDK）",
        default_selected: false,
        min_bytes: 100 * 1024 * 1024,
    },
];

fn parse_df_volumes() -> Result<Vec<VolumeInfo>, String> {
    let output = Command::new("df")
        .arg("-k")
        .output()
        .map_err(|e| format!("无法执行 df: {}", e))?;
    let stdout = String::from_utf8_lossy(&output.stdout);

    let mut volumes = Vec::new();
    for line in stdout.lines().skip(1) {
        let parts: Vec<&str> = line.split_whitespace().collect();
        if parts.len() < 9 {
            continue;
        }
        let filesystem = parts[0].to_string();
        let mount_point = parts[8..].join(" ");

        // Keep core macOS APFS volumes and external user volumes
        let keep = mount_point == "/"
            || mount_point == "/System/Volumes/Data"
            || mount_point == "/System/Volumes/VM"
            || mount_point == "/System/Volumes/Preboot"
            || mount_point == "/System/Volumes/Update"
            || (mount_point.starts_with("/Volumes/") && filesystem.starts_with("/dev/"));
        if !keep {
            continue;
        }

        let total_kb = parts[1].parse::<u64>().unwrap_or(0);
        let used_kb = parts[2].parse::<u64>().unwrap_or(0);
        let avail_kb = parts[3].parse::<u64>().unwrap_or(0);

        let total_bytes = total_kb.saturating_mul(1024);
        let used_bytes = used_kb.saturating_mul(1024);
        let available_bytes = avail_kb.saturating_mul(1024);
        let usage_percent = if total_bytes > 0 {
            ((total_bytes.saturating_sub(available_bytes)) as f64 / total_bytes as f64) * 100.0
        } else {
            0.0
        };

        let name = match mount_point.as_str() {
            "/" => "macOS 系统卷".to_string(),
            "/System/Volumes/Data" => "Macintosh HD - 数据卷".to_string(),
            "/System/Volumes/VM" => "虚拟内存交换卷 (VM Swap)".to_string(),
            "/System/Volumes/Preboot" => "预启动卷 (Preboot)".to_string(),
            "/System/Volumes/Update" => "系统更新卷 (Update)".to_string(),
            other => Path::new(other)
                .file_name()
                .map(|n| n.to_string_lossy().to_string())
                .unwrap_or_else(|| other.to_string()),
        };

        volumes.push(VolumeInfo {
            name,
            mount_point,
            filesystem,
            total_bytes,
            used_bytes,
            available_bytes,
            usage_percent,
        });
    }

    if volumes.is_empty() {
        return Err("未能解析到磁盘卷信息".to_string());
    }
    Ok(volumes)
}

fn inspect_vm_swap(recent_hours: u64) -> SwapDiagnostics {
    let vm_dir = Path::new("/System/Volumes/VM");
    let cutoff = SystemTime::now()
        .checked_sub(Duration::from_secs(recent_hours.saturating_mul(3600)))
        .unwrap_or(UNIX_EPOCH);

    let mut total_bytes = 0u64;
    let mut file_count = 0usize;
    let mut recent_bytes = 0u64;
    let mut recent_files = 0usize;

    if let Ok(rd) = fs::read_dir(vm_dir) {
        for entry in rd.filter_map(|e| e.ok()) {
            let name = entry.file_name().to_string_lossy().to_string();
            if !name.starts_with("swapfile") {
                continue;
            }
            if let Ok(meta) = entry.metadata() {
                let sz = metadata_physical_size(&meta);
                total_bytes = total_bytes.saturating_add(sz);
                file_count += 1;
                if let Ok(mtime) = meta.modified() {
                    if mtime >= cutoff {
                        recent_bytes = recent_bytes.saturating_add(sz);
                        recent_files += 1;
                    }
                }
            }
        }
    }

    let is_elevated = total_bytes >= 4 * 1024 * 1024 * 1024;
    let recommendation = if total_bytes >= 10 * 1024 * 1024 * 1024 {
        format!(
            "虚拟内存交换文件已占用 {:.1} GB（{} 个 swapfile），建议关闭高内存应用或重启 Mac 以立即回收空间。",
            total_bytes as f64 / (1024.0 * 1024.0 * 1024.0),
            file_count
        )
    } else if is_elevated {
        format!(
            "交换文件当前占用 {:.1} GB，如内存压力较大可考虑重启释放。",
            total_bytes as f64 / (1024.0 * 1024.0 * 1024.0)
        )
    } else {
        "虚拟内存交换占用处于正常范围。".to_string()
    };

    SwapDiagnostics {
        total_bytes,
        file_count,
        recent_24h_bytes: recent_bytes,
        recent_24h_files: recent_files,
        is_elevated,
        recommendation,
    }
}

fn list_local_snapshots() -> Vec<String> {
    let output = match Command::new("tmutil").args(["listlocalsnapshots", "/"]).output() {
        Ok(o) => o,
        Err(_) => return Vec::new(),
    };
    let stdout = String::from_utf8_lossy(&output.stdout);
    stdout
        .lines()
        .map(str::trim)
        .filter(|line| line.starts_with("com.apple.TimeMachine."))
        .map(|s| s.to_string())
        .collect()
}

fn detect_virtual_mounts() -> Vec<VirtualMountInfo> {
    let output = match Command::new("mount").output() {
        Ok(o) => o,
        Err(_) => return Vec::new(),
    };
    let stdout = String::from_utf8_lossy(&output.stdout);
    let mut mounts = Vec::new();
    for line in stdout.lines() {
        if line.contains("devicefs") || line.contains("CoreDevice/DeviceFS") {
            if let Some(after_on) = line.split(" on ").nth(1) {
                let mount_point = after_on.split(" (").next().unwrap_or("").trim().to_string();
                if !mount_point.is_empty() {
                    mounts.push(VirtualMountInfo {
                        mount_point,
                        fs_type: "devicefs (FSKit)".to_string(),
                        reason: "iOS 模拟器/真机虚拟挂载视图，非真实本地占用，扫描器已自动跳过".to_string(),
                    });
                }
            }
        }
    }
    mounts
}

fn detect_running_emulators() -> Vec<String> {
    let output = match Command::new("pgrep")
        .args(["-fl", "qemu-system|android.*emulator"])
        .output()
    {
        Ok(o) => o,
        Err(_) => return Vec::new(),
    };
    String::from_utf8_lossy(&output.stdout)
        .lines()
        .map(str::trim)
        .filter(|l| !l.is_empty())
        .map(|l| l.to_string())
        .collect()
}

fn detect_unavailable_simulators() -> Vec<String> {
    let output = match Command::new("xcrun").args(["simctl", "list", "devices"]).output() {
        Ok(o) => o,
        Err(_) => return Vec::new(),
    };
    String::from_utf8_lossy(&output.stdout)
        .lines()
        .filter(|l| l.contains("(unavailable"))
        .map(|l| l.trim().to_string())
        .collect()
}

impl PlatformProvider for MacOsPlatform {
    fn platform_name(&self) -> &'static str {
        "macOS"
    }

    fn disk_overview(&self) -> Result<DiskOverview, String> {
        let volumes = parse_df_volumes()?;
        let primary_volume = volumes
            .iter()
            .find(|v| v.mount_point == "/System/Volumes/Data")
            .or_else(|| volumes.iter().find(|v| v.mount_point == "/"))
            .cloned()
            .ok_or_else(|| "未找到主数据卷".to_string())?;

        let swap = inspect_vm_swap(24);
        let local_snapshots = list_local_snapshots();
        let ignored_virtual_mounts = detect_virtual_mounts();
        let home_dir = dirs::home_dir()
            .map(|p| p.to_string_lossy().to_string())
            .unwrap_or_else(|| "/Users".to_string());
        let scanned_at_epoch = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|d| d.as_secs())
            .unwrap_or(0);

        Ok(DiskOverview {
            platform: self.platform_name().to_string(),
            home_dir,
            primary_volume,
            volumes,
            swap,
            local_snapshots,
            ignored_virtual_mounts,
            scanned_at_epoch,
        })
    }

    fn smart_clean_items(&self) -> Vec<CleanupItem> {
        let home = match dirs::home_dir() {
            Some(h) => h,
            None => return Vec::new(),
        };

        let mut items: Vec<CleanupItem> = SMART_RULES
            .par_iter()
            .filter_map(|rule| {
                let target = home.join(rule.rel_path);
                if !target.exists() {
                    return None;
                }
                let (size_bytes, file_count) = entry_size_single_fs(&target);
                if size_bytes < rule.min_bytes {
                    return None;
                }
                let modified_at_epoch = fs::symlink_metadata(&target)
                    .map(|m| metadata_modified_epoch(&m))
                    .unwrap_or(0);
                Some(CleanupItem {
                    id: format!("rule:{}", rule.rel_path),
                    name: rule.name.to_string(),
                    category: rule.category.to_string(),
                    subcategory: rule.subcategory.to_string(),
                    path: target.to_string_lossy().to_string(),
                    size_bytes,
                    file_count,
                    safety: rule.safety,
                    description: rule.description.to_string(),
                    impact: rule.impact.to_string(),
                    default_selected: rule.default_selected,
                    modified_at_epoch,
                    warning_note: None,
                })
            })
            .collect();

        // 1. Detect JVM / Android Studio crash heap dumps (*.hprof in $HOME)
        if let Ok(rd) = fs::read_dir(&home) {
            for entry in rd.filter_map(|e| e.ok()) {
                let name = entry.file_name().to_string_lossy().to_string();
                if name.ends_with(".hprof") {
                    let path = entry.path();
                    if let Ok(meta) = fs::symlink_metadata(&path) {
                        let sz = metadata_physical_size(&meta);
                        if sz > 10 * 1024 * 1024 {
                            items.push(CleanupItem {
                                id: format!("hprof:{}", name),
                                name: format!("JVM 崩溃堆转储 ({})", name),
                                category: "系统与日志".to_string(),
                                subcategory: "崩溃转储".to_string(),
                                path: path.to_string_lossy().to_string(),
                                size_bytes: sz,
                                file_count: 1,
                                safety: SafetyLevel::Safe,
                                description: "IDE / Java 进程发生内存溢出 (OOM) 时生成的堆快照".to_string(),
                                impact: "除非你需要分析该次崩溃，否则可放心删除".to_string(),
                                default_selected: true,
                                modified_at_epoch: metadata_modified_epoch(&meta),
                                warning_note: None,
                            });
                        }
                    }
                }
            }
        }

        // 2. Detect large historical daemon logs in ~/.bsk
        let bsk_dir = home.join(".bsk");
        if let Ok(rd) = fs::read_dir(&bsk_dir) {
            for entry in rd.filter_map(|e| e.ok()) {
                let name = entry.file_name().to_string_lossy().to_string();
                if name.starts_with("daemon.log.") {
                    let path = entry.path();
                    if let Ok(meta) = fs::symlink_metadata(&path) {
                        let sz = metadata_physical_size(&meta);
                        if sz >= 10 * 1024 * 1024 {
                            items.push(CleanupItem {
                                id: format!("bsk-log:{}", name),
                                name: format!(".bsk 历史日志 ({})", name),
                                category: "系统与日志".to_string(),
                                subcategory: "超大归档日志".to_string(),
                                path: path.to_string_lossy().to_string(),
                                size_bytes: sz,
                                file_count: 1,
                                safety: SafetyLevel::Safe,
                                description: "工具守护进程留下的历史滚动日志文件".to_string(),
                                impact: "纯历史日志，删除不影响配置和运行".to_string(),
                                default_selected: true,
                                modified_at_epoch: metadata_modified_epoch(&meta),
                                warning_note: None,
                            });
                        }
                    }
                }
            }
        }

        // 3. Dynamic discovery of other large ~/Library/Caches/* entries (>= 150 MB)
        let covered_paths: HashSet<String> = items.iter().map(|i| i.path.clone()).collect();
        let caches_dir = home.join("Library/Caches");
        if let Ok(rd) = fs::read_dir(&caches_dir) {
            let extra_cache_paths: Vec<PathBuf> = rd
                .filter_map(|e| e.ok().map(|entry| entry.path()))
                .filter(|p| !covered_paths.contains(&p.to_string_lossy().to_string()))
                .collect();

            let discovered: Vec<CleanupItem> = extra_cache_paths
                .par_iter()
                .filter_map(|p| {
                    let (sz, count) = entry_size_single_fs(p);
                    if sz < 150 * 1024 * 1024 {
                        return None;
                    }
                    let name = p.file_name()?.to_string_lossy().to_string();
                    let modified_at_epoch = fs::symlink_metadata(p)
                        .map(|m| metadata_modified_epoch(&m))
                        .unwrap_or(0);
                    Some(CleanupItem {
                        id: format!("cache-auto:{}", name),
                        name: format!("应用缓存: {}", name),
                        category: "应用缓存".to_string(),
                        subcategory: "其他大缓存".to_string(),
                        path: p.to_string_lossy().to_string(),
                        size_bytes: sz,
                        file_count: count,
                        safety: SafetyLevel::Caution,
                        description: "位于 ~/Library/Caches 下的高占用应用缓存目录".to_string(),
                        impact: "一般可安全重建，清理前建议退出对应应用".to_string(),
                        default_selected: false,
                        modified_at_epoch,
                        warning_note: None,
                    })
                })
                .collect();
            items.extend(discovered);
        }

        // 4. Old installers in ~/Downloads (*.dmg, *.pkg, *.ipa, *.apks >= 30 MB)
        let downloads = home.join("Downloads");
        if let Ok(rd) = fs::read_dir(&downloads) {
            for entry in rd.filter_map(|e| e.ok()) {
                let path = entry.path();
                if !path.is_file() {
                    continue;
                }
                let ext = path
                    .extension()
                    .map(|e| e.to_string_lossy().to_lowercase())
                    .unwrap_or_default();
                if matches!(ext.as_str(), "dmg" | "pkg" | "ipa" | "apks") {
                    if let Ok(meta) = fs::symlink_metadata(&path) {
                        let sz = metadata_physical_size(&meta);
                        if sz >= 30 * 1024 * 1024 {
                            let name = entry.file_name().to_string_lossy().to_string();
                            items.push(CleanupItem {
                                id: format!("download-installer:{}", name),
                                name: format!("下载安装包: {}", name),
                                category: "下载安装包".to_string(),
                                subcategory: ext.to_uppercase(),
                                path: path.to_string_lossy().to_string(),
                                size_bytes: sz,
                                file_count: 1,
                                safety: SafetyLevel::Caution,
                                description: "位于 ~/Downloads 目录的软件或应用安装包".to_string(),
                                impact: "若软件已安装完毕则可清理；需要留存安装包请取消勾选".to_string(),
                                default_selected: false,
                                modified_at_epoch: metadata_modified_epoch(&meta),
                                warning_note: None,
                            });
                        }
                    }
                }
            }
        }

        items.sort_by(|a, b| b.size_bytes.cmp(&a.size_bytes));
        items
    }

    fn dev_clean_items(&self, custom_roots: &[PathBuf]) -> DevScanReport {
        let started = Instant::now();
        let home = match dirs::home_dir() {
            Some(h) => h,
            None => {
                return DevScanReport {
                    items: Vec::new(),
                    total_bytes: 0,
                    running_emulators: Vec::new(),
                    unavailable_simulators: Vec::new(),
                    scanned_roots: Vec::new(),
                    duration_ms: 0,
                }
            }
        };

        let running_emulators = detect_running_emulators();
        let unavailable_simulators = detect_unavailable_simulators();

        let mut items: Vec<CleanupItem> = Vec::new();

        // 1. Xcode DerivedData (expanded per project/cache dir)
        let dd_dir = home.join("Library/Developer/Xcode/DerivedData");
        if let Ok(rd) = fs::read_dir(&dd_dir) {
            let dd_paths: Vec<PathBuf> = rd.filter_map(|e| e.ok().map(|x| x.path())).collect();
            let dd_items: Vec<CleanupItem> = dd_paths
                .par_iter()
                .filter_map(|p| {
                    let (sz, count) = entry_size_single_fs(p);
                    if sz < 20 * 1024 * 1024 {
                        return None;
                    }
                    let name = p.file_name()?.to_string_lossy().to_string();
                    let modified_at_epoch = fs::symlink_metadata(p)
                        .map(|m| metadata_modified_epoch(&m))
                        .unwrap_or(0);
                    Some(CleanupItem {
                        id: format!("xcode-dd:{}", name),
                        name: format!("Xcode DerivedData / {}", name),
                        category: "Xcode & iOS".to_string(),
                        subcategory: "DerivedData".to_string(),
                        path: p.to_string_lossy().to_string(),
                        size_bytes: sz,
                        file_count: count,
                        safety: SafetyLevel::Safe,
                        description: "Xcode 项目构建索引与中间产物缓存".to_string(),
                        impact: "删除后完全不影响源码，下次 Xcode 编译自动重建".to_string(),
                        default_selected: true,
                        modified_at_epoch,
                        warning_note: None,
                    })
                })
                .collect();
            items.extend(dd_items);
        }

        // 2. Xcode iOS DeviceSupport (per iOS version)
        let ds_dir = home.join("Library/Developer/Xcode/iOS DeviceSupport");
        if let Ok(rd) = fs::read_dir(&ds_dir) {
            let ds_paths: Vec<PathBuf> = rd.filter_map(|e| e.ok().map(|x| x.path())).collect();
            let ds_items: Vec<CleanupItem> = ds_paths
                .par_iter()
                .filter_map(|p| {
                    let (sz, count) = entry_size_single_fs(p);
                    if sz < 50 * 1024 * 1024 {
                        return None;
                    }
                    let name = p.file_name()?.to_string_lossy().to_string();
                    let modified_at_epoch = fs::symlink_metadata(p)
                        .map(|m| metadata_modified_epoch(&m))
                        .unwrap_or(0);
                    Some(CleanupItem {
                        id: format!("xcode-ds:{}", name),
                        name: format!("iOS 真机调试符号: {}", name),
                        category: "Xcode & iOS".to_string(),
                        subcategory: "DeviceSupport".to_string(),
                        path: p.to_string_lossy().to_string(),
                        size_bytes: sz,
                        file_count: count,
                        safety: SafetyLevel::Safe,
                        description: "连接对应版本 iPhone 真机调试时从设备拉取的系统符号".to_string(),
                        impact: "仅查看日志不受影响；若再次真机断点调试同一版本，Xcode 会自动重新拉取（约 1~3 分钟）".to_string(),
                        default_selected: true,
                        modified_at_epoch,
                        warning_note: None,
                    })
                })
                .collect();
            items.extend(ds_items);
        }

        // 3. Xcode Archives
        let archives_dir = home.join("Library/Developer/Xcode/Archives");
        if archives_dir.exists() {
            let (sz, count) = entry_size_single_fs(&archives_dir);
            if sz >= 50 * 1024 * 1024 {
                items.push(CleanupItem {
                    id: "xcode-archives".to_string(),
                    name: "Xcode 历史归档 (Archives)".to_string(),
                    category: "Xcode & iOS".to_string(),
                    subcategory: "Archives".to_string(),
                    path: archives_dir.to_string_lossy().to_string(),
                    size_bytes: sz,
                    file_count: count,
                    safety: SafetyLevel::Caution,
                    description: "历史打包生成的 .xcarchive 与 dSYM 文件".to_string(),
                    impact: "若仍需用于线上版本崩溃符号化，请先备份 dSYM 再清理".to_string(),
                    default_selected: false,
                    modified_at_epoch: fs::symlink_metadata(&archives_dir)
                        .map(|m| metadata_modified_epoch(&m))
                        .unwrap_or(0),
                    warning_note: Some("包含历史版本 dSYM 符号表，清理前请确认无需回溯旧包崩溃".to_string()),
                });
            }
        }

        // 4. Gradle caches
        let gradle_caches = home.join(".gradle/caches");
        if gradle_caches.exists() {
            let (sz, count) = entry_size_single_fs(&gradle_caches);
            if sz >= 100 * 1024 * 1024 {
                items.push(CleanupItem {
                    id: "gradle-caches".to_string(),
                    name: "Gradle 全局依赖缓存 (~/.gradle/caches)".to_string(),
                    category: "Android & JVM".to_string(),
                    subcategory: "Gradle".to_string(),
                    path: gradle_caches.to_string_lossy().to_string(),
                    size_bytes: sz,
                    file_count: count,
                    safety: SafetyLevel::Safe,
                    description: "Gradle 下载的 JAR/AAR 依赖和构建转换缓存".to_string(),
                    impact: "删除后下次 Android/Gradle 构建需要联网重新下载依赖".to_string(),
                    default_selected: false,
                    modified_at_epoch: fs::symlink_metadata(&gradle_caches)
                        .map(|m| metadata_modified_epoch(&m))
                        .unwrap_or(0),
                    warning_note: None,
                });
            }
        }

        // 5. Android AVDs
        let avd_dir = home.join(".android/avd");
        if let Ok(rd) = fs::read_dir(&avd_dir) {
            for entry in rd.filter_map(|e| e.ok()) {
                let path = entry.path();
                let name = entry.file_name().to_string_lossy().to_string();
                if path.is_dir() && name.ends_with(".avd") {
                    let (sz, count) = entry_size_single_fs(&path);
                    if sz >= 50 * 1024 * 1024 {
                        let warn = if !running_emulators.is_empty() {
                            Some("检测到当前有 Android 模拟器进程正在运行，请先关闭模拟器再删除".to_string())
                        } else {
                            None
                        };
                        items.push(CleanupItem {
                            id: format!("android-avd:{}", name),
                            name: format!("Android 模拟器实例: {}", name),
                            category: "Android & JVM".to_string(),
                            subcategory: "AVD 模拟器".to_string(),
                            path: path.to_string_lossy().to_string(),
                            size_bytes: sz,
                            file_count: count,
                            safety: SafetyLevel::Caution,
                            description: "虚拟设备磁盘镜像与用户数据".to_string(),
                            impact: "删除后该模拟器及其内部安装的应用和数据会丢失，后续可在 Device Manager 重建".to_string(),
                            default_selected: false,
                            modified_at_epoch: fs::symlink_metadata(&path)
                                .map(|m| metadata_modified_epoch(&m))
                                .unwrap_or(0),
                            warning_note: warn,
                        });
                    }
                }
            }
        }

        // 6. Android SDK system-images
        let sys_img_dir = home.join("Library/Android/sdk/system-images");
        if sys_img_dir.exists() {
            let (sz, count) = entry_size_single_fs(&sys_img_dir);
            if sz >= 100 * 1024 * 1024 {
                items.push(CleanupItem {
                    id: "android-sys-images".to_string(),
                    name: "Android SDK 模拟器系统镜像 (system-images)".to_string(),
                    category: "Android & JVM".to_string(),
                    subcategory: "SDK 镜像".to_string(),
                    path: sys_img_dir.to_string_lossy().to_string(),
                    size_bytes: sz,
                    file_count: count,
                    safety: SafetyLevel::Caution,
                    description: "用于创建 Android 模拟器的系统镜像文件".to_string(),
                    impact: "只用真机或第三方模拟器可放心清理；需要时可在 SDK Manager 重新下载".to_string(),
                    default_selected: false,
                    modified_at_epoch: fs::symlink_metadata(&sys_img_dir)
                        .map(|m| metadata_modified_epoch(&m))
                        .unwrap_or(0),
                    warning_note: None,
                });
            }
        }

        // 7. Workspace project build artifacts (Rust target/, Gradle build/, node_modules/, Pods/)
        let default_roots: Vec<PathBuf> = [
            "work",
            "Documents",
            "AndroidStudioProjects",
            "IdeaProjects",
            "Projects",
            ".gemini/antigravity/scratch",
        ]
        .iter()
        .map(|rel| home.join(rel))
        .filter(|p| p.exists() && p.is_dir())
        .collect();

        let mut scan_roots = default_roots;
        for extra in custom_roots {
            if extra.exists() && extra.is_dir() && !scan_roots.contains(extra) {
                scan_roots.push(extra.clone());
            }
        }

        let artifact_items = scan_project_build_artifacts(&scan_roots);
        items.extend(artifact_items);

        items.sort_by(|a, b| b.size_bytes.cmp(&a.size_bytes));
        let total_bytes: u64 = items.iter().map(|i| i.size_bytes).sum();

        DevScanReport {
            items,
            total_bytes,
            running_emulators,
            unavailable_simulators,
            scanned_roots: scan_roots
                .into_iter()
                .map(|p| p.to_string_lossy().to_string())
                .collect(),
            duration_ms: started.elapsed().as_millis() as u64,
        }
    }

    fn reveal_in_file_manager(&self, path: &Path) -> Result<(), String> {
        Command::new("open")
            .args(["-R", &path.to_string_lossy()])
            .spawn()
            .map_err(|e| format!("无法在 Finder 中打开: {}", e))?;
        Ok(())
    }

    fn recent_swap_activity(&self, hours: u64) -> (u64, usize) {
        let diag = inspect_vm_swap(hours);
        (diag.recent_24h_bytes, diag.recent_24h_files)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn macos_disk_overview_parses_real_volumes() {
        let platform = MacOsPlatform;
        let overview = platform.disk_overview().expect("disk_overview should succeed");
        assert_eq!(overview.platform, "macOS");
        assert!(overview.primary_volume.total_bytes > 0);
        assert!(!overview.volumes.is_empty());
    }
}

