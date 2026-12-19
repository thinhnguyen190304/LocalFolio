//! Tính năng Nén & đổi định dạng ảnh hàng loạt (Rust):
//! - `scan`: quét file / thư mục để lấy danh sách ảnh + kích thước pixel từ header.
//! - `pipeline`: xử lý song song bằng Rayon (giải mã, xoay EXIF, thu nhỏ, mã hóa, ghi file không ghi đè).
//! - Các command Tauri: `scan_images`, `process_images`, `cancel_job`, `app_capabilities`.

mod pipeline;
mod scan;
#[cfg(test)]
mod tests;

use crate::error::AppError;
use crate::jobs::JobRegistry;
use serde::{Deserialize, Serialize};
use std::path::Path;
use tauri::ipc::Channel;
use tauri::State;

/// Giới hạn ảnh đầu vào: 100 megapixel (chống ảnh bomb / treo máy).
pub(super) const MAX_PIXELS: u64 = 100_000_000;
pub(super) const MAX_SCAN_FILES: usize = 5000;
pub(super) const SUPPORTED_EXT: &[&str] = &["jpg", "jpeg", "png", "webp", "bmp", "gif", "tif", "tiff"];
pub(super) const HINT_UNSUPPORTED_EXT: &[&str] = &["heic", "heif"];

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct ImageEntry {
    pub path: String,
    pub name: String,
    pub size: u64,
    pub supported: bool,
    /// Kích thước pixel đọc từ header ảnh (0×0 nếu không đọc được / không hỗ trợ).
    pub width: u32,
    pub height: u32,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ImageJob {
    pub job_id: String,
    pub files: Vec<String>,
    /// "jpg" | "png" | "webp"
    pub format: String,
    /// 1..=100
    pub quality: u8,
    /// 0 = giữ nguyên kích thước; > 0 = cạnh dài tối đa (px)
    pub max_edge: u32,
    /// None = ghi cạnh file gốc
    pub output_dir: Option<String>,
    pub suffix: String,
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct ImageProgress {
    pub done: u32,
    pub total: u32,
    pub current: String,
    pub original_bytes: u64,
    pub output_bytes: u64,
    pub failed: u32,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FileError {
    pub file: String,
    pub message: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct OutputFile {
    pub source: String,
    pub output: String,
    pub before: u64,
    pub after: u64,
    /// Kích thước pixel trước khi thu nhỏ (đã áp EXIF orientation).
    pub before_width: u32,
    pub before_height: u32,
    /// Kích thước pixel sau khi thu nhỏ / ghi file.
    pub after_width: u32,
    pub after_height: u32,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct JobSummary {
    pub total: u32,
    pub succeeded: u32,
    pub failed: u32,
    pub original_bytes: u64,
    pub output_bytes: u64,
    pub duration_ms: u64,
    pub cancelled: bool,
    pub outputs: Vec<OutputFile>,
    pub errors: Vec<FileError>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AppCapabilities {
    pub webp_output: bool,
}

pub(super) fn ext_lower(path: &Path) -> String {
    path.extension()
        .and_then(|e| e.to_str())
        .unwrap_or("")
        .to_ascii_lowercase()
}

/// Quét file ảnh từ đường dẫn kéo-thả (file hoặc thư mục).
#[tauri::command]
pub fn scan_images(path: String, recursive: bool) -> Result<Vec<ImageEntry>, AppError> {
    scan::scan_path(&path, recursive)
}

#[tauri::command]
pub fn app_capabilities() -> AppCapabilities {
    AppCapabilities {
        webp_output: cfg!(feature = "webp-lossy"),
    }
}

#[tauri::command]
pub fn cancel_job(job_id: String, registry: State<'_, JobRegistry>) -> Result<bool, AppError> {
    Ok(registry.cancel(&job_id))
}

#[tauri::command]
pub async fn process_images(
    job: ImageJob,
    on_progress: Channel<ImageProgress>,
    registry: State<'_, JobRegistry>,
) -> Result<JobSummary, AppError> {
    let reg = registry.inner().clone();
    let cancel = reg.register(&job.job_id);
    let job_id = job.job_id.clone();
    let result = tauri::async_runtime::spawn_blocking(move || {
        pipeline::run_job(job, cancel, |p| {
            let _ = on_progress.send(p);
        })
    })
    .await
    .map_err(|e| {
        AppError::with_detail(
            "JOB",
            "Tiến trình xử lý ảnh gặp lỗi không mong muốn",
            e.to_string(),
        )
    });
    reg.remove(&job_id);
    result?
}
