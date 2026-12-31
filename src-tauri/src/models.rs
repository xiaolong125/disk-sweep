use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum SafetyLevel {
    Safe,
    Caution,
    Warning,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum DeleteMode {
    Trash,
    Permanent,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct VolumeInfo {
    pub name: String,
    pub mount_point: String,
    pub filesystem: String,
    pub total_bytes: u64,
    pub used_bytes: u64,
    pub available_bytes: u64,
    pub usage_percent: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SwapDiagnostics {
    pub total_bytes: u64,
    pub file_count: usize,
    pub recent_24h_bytes: u64,
    pub recent_24h_files: usize,
    pub is_elevated: bool,
    pub recommendation: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct VirtualMountInfo {
    pub mount_point: String,
    pub fs_type: String,
    pub reason: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DiskOverview {
    pub platform: String,
    pub home_dir: String,
    pub primary_volume: VolumeInfo,
    pub volumes: Vec<VolumeInfo>,
    pub swap: SwapDiagnostics,
    pub local_snapshots: Vec<String>,
    pub ignored_virtual_mounts: Vec<VirtualMountInfo>,
    pub scanned_at_epoch: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CleanupItem {
    pub id: String,
    pub name: String,
    pub category: String,
    pub subcategory: String,
    pub path: String,
    pub size_bytes: u64,
    pub file_count: u64,
    pub safety: SafetyLevel,
    pub description: String,
    pub impact: String,
    pub default_selected: bool,
    pub modified_at_epoch: u64,
    pub warning_note: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SmartScanReport {
    pub platform: String,
    pub items: Vec<CleanupItem>,
    pub total_bytes: u64,
    pub safe_bytes: u64,
    pub caution_bytes: u64,
    pub duration_ms: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DevScanReport {
    pub items: Vec<CleanupItem>,
    pub total_bytes: u64,
    pub running_emulators: Vec<String>,
    pub unavailable_simulators: Vec<String>,
    pub scanned_roots: Vec<String>,
    pub duration_ms: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ExplorerEntry {
    pub name: String,
    pub path: String,
    pub size_bytes: u64,
    pub file_count: u64,
    pub is_dir: bool,
    pub is_hidden: bool,
    pub modified_at_epoch: u64,
    pub protected: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ExplorerReport {
    pub current_path: String,
    pub parent_path: Option<String>,
    pub total_bytes: u64,
    pub entries: Vec<ExplorerEntry>,
    pub duration_ms: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RecentFileEntry {
    pub name: String,
    pub path: String,
    pub parent_dir: String,
    pub size_bytes: u64,
    pub modified_at_epoch: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RecentDirSummary {
    pub name: String,
    pub path: String,
    pub total_bytes: u64,
    pub file_count: usize,
    pub latest_modified_at_epoch: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RecentGrowthReport {
    pub root_path: String,
    pub hours: u64,
    pub min_size_bytes: u64,
    pub total_bytes: u64,
    pub files: Vec<RecentFileEntry>,
    pub top_dirs: Vec<RecentDirSummary>,
    pub swap_recent_bytes: u64,
    pub swap_recent_files: usize,
    pub duration_ms: u64,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CleanRequest {
    pub paths: Vec<String>,
    pub mode: DeleteMode,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CleanItemResult {
    pub path: String,
    pub success: bool,
    pub freed_bytes: u64,
    pub error: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CleanReport {
    pub mode: DeleteMode,
    pub total_freed_bytes: u64,
    pub succeeded: usize,
    pub failed: usize,
    pub results: Vec<CleanItemResult>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LargeFileEntry {
    pub name: String,
    pub path: String,
    pub parent_dir: String,
    pub size_bytes: u64,
    pub modified_at_epoch: u64,
    pub extension: String,
    pub file_category: String,
    pub protected: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LargeDirEntry {
    pub name: String,
    pub path: String,
    pub parent_dir: String,
    pub size_bytes: u64,
    pub file_count: u64,
    pub modified_at_epoch: u64,
    pub depth: usize,
    pub protected: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LargeItemsReport {
    pub root_path: String,
    pub min_size_bytes: u64,
    pub large_files: Vec<LargeFileEntry>,
    pub large_dirs: Vec<LargeDirEntry>,
    pub total_large_files_bytes: u64,
    pub total_scanned_files: u64,
    pub duration_ms: u64,
}
