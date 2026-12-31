pub mod ai;
pub mod commands;
pub mod models;
pub mod platform;
pub mod safety;
pub mod scanner;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![
            commands::get_disk_overview,
            commands::scan_smart_clean,
            commands::scan_dev_clean,
            commands::scan_explorer_dir,
            commands::scan_recent_disk_growth,
            commands::execute_clean,
            commands::reveal_in_finder,
            commands::inspect_path_for_ai,
            commands::ask_ai_about_path,
            commands::scan_large_files_and_dirs,
        ])
        .run(tauri::generate_context!())
        .expect("error while running DiskSweep");
}
