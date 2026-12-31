use std::path::{Path, PathBuf};

use crate::models::{CleanupItem, DevScanReport, DiskOverview};

#[cfg(target_os = "macos")]
pub mod macos;
#[cfg(target_os = "windows")]
pub mod windows;
#[cfg(target_os = "linux")]
pub mod linux;

/// Cross-platform abstraction so v1 focuses on macOS while v2/v3 cleanly plug in
/// Windows and Linux implementations without touching UI or core orchestration.
pub trait PlatformProvider: Send + Sync {
    fn platform_name(&self) -> &'static str;
    fn disk_overview(&self) -> Result<DiskOverview, String>;
    fn smart_clean_items(&self) -> Vec<CleanupItem>;
    fn dev_clean_items(&self, custom_roots: &[PathBuf]) -> DevScanReport;
    fn reveal_in_file_manager(&self, path: &Path) -> Result<(), String>;
    fn recent_swap_activity(&self, hours: u64) -> (u64, usize);
}

pub fn current_platform() -> Box<dyn PlatformProvider> {
    #[cfg(target_os = "macos")]
    {
        Box::new(macos::MacOsPlatform)
    }
    #[cfg(target_os = "windows")]
    {
        Box::new(windows::WindowsPlatform)
    }
    #[cfg(target_os = "linux")]
    {
        Box::new(linux::LinuxPlatform)
    }
}
