use std::fs;
use std::path::{Path, PathBuf};

use crate::models::{CleanItemResult, CleanReport, DeleteMode};
use crate::scanner::entry_size_single_fs;

/// Returns true if `path` is a critical system or user root directory that must NEVER be deleted.
pub fn is_protected_path(path: &Path) -> bool {
    let normalized = fs::canonicalize(path).unwrap_or_else(|_| path.to_path_buf());
    let s = normalized.to_string_lossy();

    // Critical OS roots (macOS / Linux / Windows)
    const PROTECTED_EXACT: &[&str] = &[
        "/",
        "/System",
        "/Applications",
        "/Library",
        "/Users",
        "/Volumes",
        "/bin",
        "/sbin",
        "/usr",
        "/etc",
        "/var",
        "/private",
        "/private/var",
        "/private/etc",
        "/opt",
        "/cores",
        "C:\\",
        "C:\\Windows",
        "C:\\Program Files",
        "C:\\Program Files (x86)",
        "C:\\Users",
    ];

    if PROTECTED_EXACT.iter().any(|&p| s == p) {
        return true;
    }

    if let Some(home) = dirs::home_dir() {
        let home_norm = fs::canonicalize(&home).unwrap_or(home);
        if normalized == home_norm {
            return true;
        }
        const PROTECTED_HOME_CHILDREN: &[&str] = &[
            "Library",
            "Library/Application Support",
            "Library/Preferences",
            "Library/Keychains",
            "Library/Developer",
            "Library/Developer/CoreDevice",
            "Library/Developer/CoreDevice/DeviceFS",
            "Documents",
            "Desktop",
            "Downloads",
            "Applications",
            "Pictures",
            "Movies",
            "Music",
            ".ssh",
            ".gnupg",
            ".aws",
            ".kube",
        ];
        for rel in PROTECTED_HOME_CHILDREN {
            let candidate = home_norm.join(rel);
            if normalized == candidate {
                return true;
            }
        }
    }

    // Never touch virtual DeviceFS paths
    if s.contains("/Library/Developer/CoreDevice/DeviceFS") {
        return true;
    }

    false
}

pub fn clean_paths(paths: &[String], mode: DeleteMode) -> CleanReport {
    let mut results = Vec::with_capacity(paths.len());
    let mut total_freed_bytes = 0u64;
    let mut succeeded = 0usize;
    let mut failed = 0usize;

    for raw in paths {
        let path = PathBuf::from(raw);
        if is_protected_path(&path) {
            failed += 1;
            results.push(CleanItemResult {
                path: raw.clone(),
                success: false,
                freed_bytes: 0,
                error: Some("安全保护：禁止删除系统或用户关键根目录".to_string()),
            });
            continue;
        }

        if !path.exists() && fs::symlink_metadata(&path).is_err() {
            failed += 1;
            results.push(CleanItemResult {
                path: raw.clone(),
                success: false,
                freed_bytes: 0,
                error: Some("路径不存在或已被清理".to_string()),
            });
            continue;
        }

        let (estimated_size, _) = entry_size_single_fs(&path);

        let op_res: Result<(), String> = match mode {
            DeleteMode::Trash => trash::delete(&path).map_err(|e| format!("移至废纸篓失败: {}", e)),
            DeleteMode::Permanent => {
                let is_dir = fs::symlink_metadata(&path)
                    .map(|m| m.is_dir())
                    .unwrap_or(false);
                if is_dir {
                    fs::remove_dir_all(&path).map_err(|e| format!("彻底删除目录失败: {}", e))
                } else {
                    fs::remove_file(&path).map_err(|e| format!("彻底删除文件失败: {}", e))
                }
            }
        };

        match op_res {
            Ok(()) => {
                succeeded += 1;
                total_freed_bytes = total_freed_bytes.saturating_add(estimated_size);
                results.push(CleanItemResult {
                    path: raw.clone(),
                    success: true,
                    freed_bytes: estimated_size,
                    error: None,
                });
            }
            Err(err) => {
                failed += 1;
                results.push(CleanItemResult {
                    path: raw.clone(),
                    success: false,
                    freed_bytes: 0,
                    error: Some(err),
                });
            }
        }
    }

    CleanReport {
        mode,
        total_freed_bytes,
        succeeded,
        failed,
        results,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::time::{SystemTime, UNIX_EPOCH};

    #[test]
    fn protects_critical_roots() {
        assert!(is_protected_path(Path::new("/")));
        assert!(is_protected_path(Path::new("/System")));
        if let Some(home) = dirs::home_dir() {
            assert!(is_protected_path(&home));
            assert!(is_protected_path(&home.join("Documents")));
            assert!(is_protected_path(&home.join("Library")));
            assert!(is_protected_path(&home.join(".ssh")));
        }
    }

    #[test]
    fn permanent_delete_works_on_temp_dir_and_rejects_root() {
        let stamp = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap()
            .as_nanos();
        let tmp_dir = std::env::temp_dir().join(format!("disk_sweep_test_{}", stamp));
        fs::create_dir_all(&tmp_dir).unwrap();
        let tmp_file = tmp_dir.join("dummy.bin");
        fs::write(&tmp_file, vec![0u8; 4096]).unwrap();

        let report = clean_paths(
            &[
                "/".to_string(),
                tmp_dir.to_string_lossy().to_string(),
            ],
            DeleteMode::Permanent,
        );

        assert_eq!(report.succeeded, 1);
        assert_eq!(report.failed, 1);
        assert!(!tmp_dir.exists());
    }
}
