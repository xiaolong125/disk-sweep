use std::path::{Path, PathBuf};
use std::process::Command;

use crate::models::{
    CleanupItem, DevScanReport, DiskOverview, SwapDiagnostics, VolumeInfo,
};
use crate::platform::PlatformProvider;
use crate::scanner::scan_project_build_artifacts;

/// Windows platform adapter (v2 roadmap).
/// Provides the same PlatformProvider contract for future Windows support
/// (%LOCALAPPDATA%\Temp, Windows Update cache, Recycle Bin, WSL2 vhdx, etc.).
pub struct WindowsPlatform;

impl PlatformProvider for WindowsPlatform {
    fn platform_name(&self) -> &'static str {
        "Windows"
    }

    fn disk_overview(&self) -> Result<DiskOverview, String> {
        let home_dir = dirs::home_dir()
            .map(|p| p.to_string_lossy().to_string())
            .unwrap_or_else(|| "C:\\Users".to_string());
        let primary = VolumeInfo {
            name: "Local Disk (C:)".to_string(),
            mount_point: "C:\\".to_string(),
            filesystem: "NTFS".to_string(),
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
                recommendation: "Windows pagefile diagnostics planned for v2.".to_string(),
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
        Command::new("explorer")
            .arg(format!("/select,{}", path.display()))
            .spawn()
            .map_err(|e| format!("无法在资源管理器中打开: {}", e))?;
        Ok(())
    }

    fn recent_swap_activity(&self, _hours: u64) -> (u64, usize) {
        (0, 0)
    }
}
