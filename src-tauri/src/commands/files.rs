use crate::error::AppError;
use serde::Serialize;
use std::fs::{self, OpenOptions};
use std::io::Write;
use std::path::{Path, PathBuf};
use std::time::UNIX_EPOCH;
use tauri::ipc::{InvokeBody, Request, Response};

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FileStat {
    pub size: u64,
    pub mtime_ms: u64,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WrittenFile {
    pub path: String,
    pub size: u64,
}

fn display_name(path: &str) -> String {
    Path::new(path)
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or(path)
        .to_string()
}

/// Ghi file mà **không bao giờ ghi đè**: nếu tên đã tồn tại thì tự thêm ` (2)`, ` (3)`...
/// Dùng `create_new` để việc chọn tên là nguyên tử. Trả về đường dẫn thực tế đã ghi.
pub fn write_unique(path: &Path, bytes: &[u8]) -> Result<PathBuf, AppError> {
    if let Some(parent) = path.parent() {
        if !parent.as_os_str().is_empty() {
            fs::create_dir_all(parent).map_err(|e| {
                AppError::with_detail(
                    "MKDIR",
                    "Không tạo được thư mục đầu ra",
                    format!("{}: {e}", parent.display()),
                )
            })?;
        }
    }

    let mut candidate = path.to_path_buf();
    let mut n: u32 = 2;
    loop {
        match OpenOptions::new().write(true).create_new(true).open(&candidate) {
            Ok(mut file) => {
                if let Err(e) = file.write_all(bytes).and_then(|_| file.flush()) {
                    drop(file);
                    let _ = fs::remove_file(&candidate);
                    return Err(AppError::with_detail(
                        "WRITE",
                        "Không ghi được file",
                        format!("{}: {e}", candidate.display()),
                    ));
                }
                return Ok(candidate);
            }
            Err(e) if e.kind() == std::io::ErrorKind::AlreadyExists => {
                let stem = path
                    .file_stem()
                    .and_then(|s| s.to_str())
                    .unwrap_or("file");
                let name = match path.extension().and_then(|s| s.to_str()) {
                    Some(ext) => format!("{stem} ({n}).{ext}"),
                    None => format!("{stem} ({n})"),
                };
                candidate = path.with_file_name(name);
                n += 1;
                if n > 9999 {
                    return Err(AppError::new(
                        "NAME",
                        "Không tìm được tên file trống để lưu",
                    ));
                }
            }
            Err(e) => {
                return Err(AppError::with_detail(
                    "WRITE",
                    "Không ghi được file",
                    format!("{}: {e}", candidate.display()),
                ));
            }
        }
    }
}

fn percent_decode(input: &str) -> Result<String, AppError> {
    let bytes = input.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'%' && i + 2 < bytes.len() {
            let hi = (bytes[i + 1] as char).to_digit(16);
            let lo = (bytes[i + 2] as char).to_digit(16);
            if let (Some(h), Some(l)) = (hi, lo) {
                out.push((h * 16 + l) as u8);
                i += 3;
                continue;
            }
        }
        out.push(bytes[i]);
        i += 1;
    }
    String::from_utf8(out)
        .map_err(|e| AppError::with_detail("BAD_PATH", "Đường dẫn không hợp lệ", e.to_string()))
}

#[tauri::command]
pub fn stat_file(path: String) -> Result<FileStat, AppError> {
    let meta = fs::metadata(&path).map_err(|e| {
        AppError::with_detail(
            "STAT",
            format!("Không tìm thấy file: {}", display_name(&path)),
            format!("{path}: {e}"),
        )
    })?;
    let mtime_ms = meta
        .modified()
        .ok()
        .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0);
    Ok(FileStat {
        size: meta.len(),
        mtime_ms,
    })
}

#[tauri::command]
pub fn read_file(path: String) -> Result<Response, AppError> {
    let bytes = fs::read(&path).map_err(|e| {
        AppError::with_detail(
            "READ",
            format!("Không đọc được file: {}", display_name(&path)),
            format!("{path}: {e}"),
        )
    })?;
    Ok(Response::new(bytes))
}

/// Nhận bytes thô qua Raw IPC (`invoke('write_file', uint8array, { headers: { 'x-path': encodeURIComponent(path) } })`).
#[tauri::command]
pub fn write_file(request: Request<'_>) -> Result<WrittenFile, AppError> {
    let encoded = request
        .headers()
        .get("x-path")
        .and_then(|v| v.to_str().ok())
        .ok_or_else(|| AppError::new("BAD_REQUEST", "Thiếu đường dẫn đầu ra"))?;
    let path = PathBuf::from(percent_decode(encoded)?);
    let bytes = match request.body() {
        InvokeBody::Raw(bytes) => bytes.as_slice(),
        _ => {
            return Err(AppError::new(
                "BAD_REQUEST",
                "Dữ liệu file gửi lên không hợp lệ",
            ))
        }
    };
    let written = write_unique(&path, bytes)?;
    Ok(WrittenFile {
        path: written.to_string_lossy().into_owned(),
        size: bytes.len() as u64,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn percent_decode_handles_vietnamese() {
        let encoded = "%C4%90%C6%A1n%20xin%20vi%E1%BB%87c.pdf";
        assert_eq!(percent_decode(encoded).unwrap(), "Đơn xin việc.pdf");
    }

    #[test]
    fn write_unique_never_overwrites() {
        let dir = std::env::temp_dir().join(format!("gtgn-test-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        let target = dir.join("ho-so.pdf");
        let first = write_unique(&target, b"one").unwrap();
        let second = write_unique(&target, b"two").unwrap();
        let third = write_unique(&target, b"three").unwrap();
        assert_eq!(first, target);
        assert_eq!(second.file_name().unwrap().to_str().unwrap(), "ho-so (2).pdf");
        assert_eq!(third.file_name().unwrap().to_str().unwrap(), "ho-so (3).pdf");
        assert_eq!(fs::read(&first).unwrap(), b"one");
        assert_eq!(fs::read(&second).unwrap(), b"two");
        let _ = fs::remove_dir_all(&dir);
    }
}
