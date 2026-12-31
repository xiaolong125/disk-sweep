use std::path::PathBuf;
use std::time::Instant;

use crate::ai::{
    ask_ai_about_path as ai_ask_path, inspect_path_for_ai as ai_inspect_path, AskAiRequest,
    AskAiResponse, PathInspectionContext,
};
use crate::models::{
    CleanReport, CleanRequest, DevScanReport, DiskOverview, ExplorerReport, LargeItemsReport,
    RecentGrowthReport, SafetyLevel, SmartScanReport,
};
use crate::platform::current_platform;
use crate::safety::clean_paths;
use crate::scanner::{scan_directory_children, scan_large_items, scan_recent_growth};

#[tauri::command]
pub async fn get_disk_overview() -> Result<DiskOverview, String> {
    tokio::task::spawn_blocking(|| {
        let platform = current_platform();
        platform.disk_overview()
    })
    .await
    .map_err(|e| format!("扫描任务异常: {}", e))?
}

#[tauri::command]
pub async fn scan_smart_clean() -> Result<SmartScanReport, String> {
    tokio::task::spawn_blocking(|| {
        let started = Instant::now();
        let platform = current_platform();
        let items = platform.smart_clean_items();
        let total_bytes = items.iter().map(|i| i.size_bytes).sum();
        let safe_bytes = items
            .iter()
            .filter(|i| i.safety == SafetyLevel::Safe)
            .map(|i| i.size_bytes)
            .sum();
        let caution_bytes = items
            .iter()
            .filter(|i| i.safety != SafetyLevel::Safe)
            .map(|i| i.size_bytes)
            .sum();

        SmartScanReport {
            platform: platform.platform_name().to_string(),
            items,
            total_bytes,
            safe_bytes,
            caution_bytes,
            duration_ms: started.elapsed().as_millis() as u64,
        }
    })
    .await
    .map_err(|e| format!("智能扫描异常: {}", e))
}

#[tauri::command]
pub async fn scan_dev_clean(custom_roots: Option<Vec<String>>) -> Result<DevScanReport, String> {
    tokio::task::spawn_blocking(move || {
        let platform = current_platform();
        let roots: Vec<PathBuf> = custom_roots
            .unwrap_or_default()
            .into_iter()
            .map(PathBuf::from)
            .collect();
        platform.dev_clean_items(&roots)
    })
    .await
    .map_err(|e| format!("开发者扫描异常: {}", e))
}

#[tauri::command]
pub async fn scan_explorer_dir(
    path: Option<String>,
    include_hidden: Option<bool>,
) -> Result<ExplorerReport, String> {
    tokio::task::spawn_blocking(move || {
        let target = match path {
            Some(p) if !p.trim().is_empty() => PathBuf::from(p),
            _ => dirs::home_dir().ok_or_else(|| "无法定位用户主目录".to_string())?,
        };
        scan_directory_children(&target, include_hidden.unwrap_or(true))
    })
    .await
    .map_err(|e| format!("目录分析异常: {}", e))?
}

#[tauri::command]
pub async fn scan_recent_disk_growth(
    hours: u64,
    min_size_mb: u64,
    root_path: Option<String>,
) -> Result<RecentGrowthReport, String> {
    tokio::task::spawn_blocking(move || {
        let platform = current_platform();
        let root = match root_path {
            Some(p) if !p.trim().is_empty() => PathBuf::from(p),
            _ => dirs::home_dir().ok_or_else(|| "无法定位用户主目录".to_string())?,
        };
        let (swap_bytes, swap_files) = platform.recent_swap_activity(hours);
        let min_bytes = min_size_mb.saturating_mul(1024 * 1024);
        Ok(scan_recent_growth(&root, hours, min_bytes, swap_bytes, swap_files))
    })
    .await
    .map_err(|e| format!("近期增长扫描异常: {}", e))?
}

#[tauri::command]
pub async fn execute_clean(request: CleanRequest) -> Result<CleanReport, String> {
    tokio::task::spawn_blocking(move || clean_paths(&request.paths, request.mode))
        .await
        .map_err(|e| format!("清理任务异常: {}", e))
}

#[tauri::command]
pub async fn reveal_in_finder(path: String) -> Result<(), String> {
    tokio::task::spawn_blocking(move || {
        let platform = current_platform();
        platform.reveal_in_file_manager(&PathBuf::from(path))
    })
    .await
    .map_err(|e| format!("打开文件管理器失败: {}", e))?
}

#[tauri::command]
pub async fn inspect_path_for_ai(path: String) -> Result<PathInspectionContext, String> {
    tokio::task::spawn_blocking(move || ai_inspect_path(&path))
        .await
        .map_err(|e| format!("路径体检异常: {}", e))?
}

#[tauri::command]
pub async fn ask_ai_about_path(request: AskAiRequest) -> Result<AskAiResponse, String> {
    ai_ask_path(request).await
}

#[tauri::command]
pub async fn scan_large_files_and_dirs(
    min_size_mb: u64,
    root_path: Option<String>,
) -> Result<LargeItemsReport, String> {
    tokio::task::spawn_blocking(move || {
        let root = match root_path {
            Some(p) if !p.trim().is_empty() => PathBuf::from(p),
            _ => dirs::home_dir().ok_or_else(|| "无法定位用户主目录".to_string())?,
        };
        let min_bytes = min_size_mb.max(10).saturating_mul(1024 * 1024);
        scan_large_items(&root, min_bytes)
    })
    .await
    .map_err(|e| format!("大文件扫描异常: {}", e))?
}
