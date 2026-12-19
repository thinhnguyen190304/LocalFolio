use super::{ext_lower, ImageEntry, HINT_UNSUPPORTED_EXT, MAX_SCAN_FILES, SUPPORTED_EXT};
use crate::error::AppError;
use std::fs;
use std::path::{Path, PathBuf};

fn push_candidate(path: &Path, out: &mut Vec<ImageEntry>) {
    if out.len() >= MAX_SCAN_FILES {
        return;
    }
    let ext = ext_lower(path);
    let supported = SUPPORTED_EXT.contains(&ext.as_str());
    let hinted = HINT_UNSUPPORTED_EXT.contains(&ext.as_str());
    if !supported && !hinted {
        return;
    }
    let meta = match fs::metadata(path) {
        Ok(m) if m.is_file() => m,
        _ => return,
    };
    // Đọc kích thước pixel từ header (rất nhanh, không giải mã toàn ảnh) để UI hiển thị và biết ảnh nào sẽ được thu nhỏ.
    let (width, height) = if supported {
        image::image_dimensions(path).unwrap_or((0, 0))
    } else {
        (0, 0)
    };
    out.push(ImageEntry {
        path: path.to_string_lossy().into_owned(),
        name: path
            .file_name()
            .and_then(|n| n.to_str())
            .unwrap_or("")
            .to_string(),
        size: meta.len(),
        supported,
        width,
        height,
    });
}

fn walk_dir(dir: &Path, recursive: bool, depth: u8, out: &mut Vec<ImageEntry>) {
    if out.len() >= MAX_SCAN_FILES || depth > 12 {
        return;
    }
    let entries = match fs::read_dir(dir) {
        Ok(e) => e,
        Err(_) => return,
    };
    let mut paths: Vec<PathBuf> = entries.flatten().map(|e| e.path()).collect();
    paths.sort();
    for p in paths {
        if out.len() >= MAX_SCAN_FILES {
            return;
        }
        if p.is_dir() {
            let name = p.file_name().and_then(|n| n.to_str()).unwrap_or("");
            if recursive && !name.starts_with('.') {
                walk_dir(&p, recursive, depth + 1, out);
            }
        } else {
            push_candidate(&p, out);
        }
    }
}

/// Quét 1 đường dẫn (file hoặc thư mục) thành danh sách ảnh; file chưa hỗ trợ (HEIC/HEIF) vẫn được liệt kê kèm cờ `supported = false`.
pub(super) fn scan_path(path: &str, recursive: bool) -> Result<Vec<ImageEntry>, AppError> {
    let p = PathBuf::from(path);
    let meta = fs::metadata(&p).map_err(|e| {
        AppError::with_detail(
            "SCAN",
            "Không truy cập được đường dẫn đã thả",
            format!("{path}: {e}"),
        )
    })?;
    let mut out = Vec::new();
    if meta.is_file() {
        push_candidate(&p, &mut out);
    } else if meta.is_dir() {
        walk_dir(&p, recursive, 0, &mut out);
    }
    Ok(out)
}
