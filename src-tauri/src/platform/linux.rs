use std::path::{Path, PathBuf};
use std::process::Command;

use crate::models::{
    CleanupItem, DevScanReport, DiskOverview, SwapDiagnostics, VolumeInfo,
};
use crate::platform::PlatformProvider;
use crate::scanner::scan_project_build_artifacts;

/// Linux platform adapter (v2 roadmap).
/// Provides the same PlatformProvider contract for future Linux support
/// (~/.cache, /var/log/journal, Flatpak/Snap caches, Docker, etc.).
pub struct LinuxPlatform;

impl PlatformProvider for LinuxPlatform {
    fn platform_name(&self) -> &'static str {
        "Linux"
    }

    fn disk_overview(&self) -> Result<DiskOverview, String> {
        let home_dir = dirs::home_dir()
            .map(|p| p.to_string_lossy().to_string())
            .unwrap_or_else(|| "/home".to_string());
        let primary = VolumeInfo {
            name: "Root (/)".to_string(),
            mount_point: "/".to_string(),
            filesystem: "ext4".to_string(),
            total_bytes: 0,
            used_bytes: 0,
            available_bytes: 0,
            usage_percent: 0.0,
        };
        Ok(DiskOverview {
            platform: self.platform_name().to_string(),
            home_dir,
            primary_volume: primary.clone(),
            volumes: vec![primary],
            swap: SwapDiagnostics {
                total_bytes: 0,
                file_count: 0,
                recent_24h_bytes: 0,
                recent_24h_files: 0,
                is_elevated: false,
                recommendation: "Linux swap & journald diagnostics planned for v2.".to_string(),
            },
            local_snapshots: Vec::new(),
            ignored_virtual_mounts: Vec::new(),
            scanned_at_epoch: 0,
        })
    }

    fn smart_clean_items(&self) -> Vec<CleanupItem> {
        Vec::new()
    }

    fn dev_clean_items(&self, custom_roots: &[PathBuf]) -> DevScanReport {
        let items = scan_project_build_artifacts(custom_roots);
        let total_bytes = items.iter().map(|i| i.size_bytes).sum();
        DevScanReport {
            items,
            total_bytes,
            running_emulators: Vec::new(),
            unavailable_simulators: Vec::new(),
            scanned_roots: custom_roots
                .iter()
                .map(|p| p.to_string_lossy().to_string())
                .collect(),
            duration_ms: 0,
        }
    }

    fn reveal_in_file_manager(&self, path: &Path) -> Result<(), String> {
        let target = if path.is_dir() {
            path
        } else {
            path.parent().unwrap_or(path)
        };
        Command::new("xdg-open")
            .arg(target)
            .spawn()
            .map_err(|e| format!("无法在文件管理器中打开: {}", e))?;
        Ok(())
    }

    fn recent_swap_activity(&self, _hours: u64) -> (u64, usize) {
        (0, 0)
    }
}
