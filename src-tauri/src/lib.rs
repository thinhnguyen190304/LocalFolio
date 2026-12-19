mod commands;
mod error;
mod jobs;

use commands::files::{read_file, stat_file, write_file};
use commands::images::{
    app_capabilities, cancel_job, process_images, scan_images,
};
use jobs::JobRegistry;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .manage(JobRegistry::default())
        .invoke_handler(tauri::generate_handler![
            stat_file,
            read_file,
            write_file,
            scan_images,
            process_images,
            cancel_job,
            app_capabilities
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
