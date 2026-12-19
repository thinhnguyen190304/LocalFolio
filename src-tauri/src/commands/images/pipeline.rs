use super::{
    ext_lower, FileError, ImageJob, ImageProgress, JobSummary, OutputFile, HINT_UNSUPPORTED_EXT,
    MAX_PIXELS, SUPPORTED_EXT,
};
use crate::commands::files::write_unique;
use crate::error::AppError;
use image::{DynamicImage, ImageDecoder, ImageFormat, ImageReader};
use rayon::prelude::*;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, AtomicU32, AtomicU64, Ordering};
use std::sync::Arc;
use std::time::Instant;

/// Chạy cả job ảnh trên thread pool riêng (Rayon): mỗi file độc lập, lỗi 1 file không làm hỏng cả batch.
pub(super) fn run_job<F>(
    job: ImageJob,
    cancel: Arc<AtomicBool>,
    on_progress: F,
) -> Result<JobSummary, AppError>
where
    F: Fn(ImageProgress) + Sync,
{
    let started = Instant::now();
    let total = job.files.len() as u32;

    let threads = std::thread::available_parallelism()
        .map(|n| n.get())
        .unwrap_or(4)
        .saturating_sub(1)
        .max(1);
    let pool = rayon::ThreadPoolBuilder::new()
        .num_threads(threads)
        .build()
        .map_err(|e| {
            AppError::with_detail("POOL", "Không khởi tạo được luồng xử lý ảnh", e.to_string())
        })?;

    let done = AtomicU32::new(0);
    let failed_count = AtomicU32::new(0);
    let orig_bytes = AtomicU64::new(0);
    let out_bytes = AtomicU64::new(0);

    let items: Vec<Option<Result<OutputFile, FileError>>> = pool.install(|| {
        job.files
            .par_iter()
            .map(|file| {
                if cancel.load(Ordering::SeqCst) {
                    return None;
                }
                let path = Path::new(file);
                let name = path
                    .file_name()
                    .and_then(|n| n.to_str())
                    .unwrap_or(file.as_str())
                    .to_string();

                let result = process_one(path, &job);
                match &result {
                    Ok(out) => {
                        orig_bytes.fetch_add(out.before, Ordering::Relaxed);
                        out_bytes.fetch_add(out.after, Ordering::Relaxed);
                    }
                    Err(_) => {
                        failed_count.fetch_add(1, Ordering::Relaxed);
                    }
                }

                let d = done.fetch_add(1, Ordering::Relaxed) + 1;
                on_progress(ImageProgress {
                    done: d,
                    total,
                    current: name,
                    original_bytes: orig_bytes.load(Ordering::Relaxed),
                    output_bytes: out_bytes.load(Ordering::Relaxed),
                    failed: failed_count.load(Ordering::Relaxed),
                });

                Some(result.map_err(|e| FileError {
                    file: file.clone(),
                    message: e.message,
                }))
            })
            .collect()
    });

    let mut outputs = Vec::new();
    let mut errors = Vec::new();
    for item in items.into_iter().flatten() {
        match item {
            Ok(o) => outputs.push(o),
            Err(e) => errors.push(e),
        }
    }

    let cancelled = cancel.load(Ordering::SeqCst);
    let original_bytes: u64 = outputs.iter().map(|o| o.before).sum();
    let output_bytes: u64 = outputs.iter().map(|o| o.after).sum();

    Ok(JobSummary {
        total,
        succeeded: outputs.len() as u32,
        failed: errors.len() as u32,
        original_bytes,
        output_bytes,
        duration_ms: started.elapsed().as_millis() as u64,
        cancelled,
        outputs,
        errors,
    })
}

/// Xử lý 1 ảnh: kiểm tra định dạng + giới hạn pixel → giải mã (áp EXIF orientation) → thu nhỏ cạnh dài → mã hóa → ghi file mới.
pub(super) fn process_one(src: &Path, job: &ImageJob) -> Result<OutputFile, AppError> {
    let ext = ext_lower(src);
    if HINT_UNSUPPORTED_EXT.contains(&ext.as_str()) {
        return Err(AppError::new(
            "HEIC",
            "Ảnh HEIC/HEIF (iPhone) chưa được hỗ trợ — hãy chuyển sang JPG trước",
        ));
    }
    if !SUPPORTED_EXT.contains(&ext.as_str()) {
        return Err(AppError::new("UNSUPPORTED", "Định dạng ảnh không được hỗ trợ"));
    }

    let before = fs::metadata(src).map(|m| m.len()).unwrap_or(0);

    // Đọc kích thước trước khi giải mã để chặn ảnh quá lớn.
    let dims_reader = ImageReader::open(src)
        .map_err(|e| AppError::with_detail("OPEN", "Không mở được file ảnh", e.to_string()))?
        .with_guessed_format()
        .map_err(|e| {
            AppError::with_detail("FORMAT", "Không nhận diện được định dạng ảnh", e.to_string())
        })?;
    let (w, h) = dims_reader
        .into_dimensions()
        .map_err(|e| AppError::with_detail("DECODE", "Không đọc được kích thước ảnh", e.to_string()))?;
    if (w as u64) * (h as u64) > MAX_PIXELS {
        return Err(AppError::new(
            "TOO_LARGE",
            format!("Ảnh quá lớn ({w}×{h} px, vượt giới hạn 100 MP)"),
        ));
    }

    let reader = ImageReader::open(src)
        .map_err(|e| AppError::with_detail("OPEN", "Không mở được file ảnh", e.to_string()))?
        .with_guessed_format()
        .map_err(|e| {
            AppError::with_detail("FORMAT", "Không nhận diện được định dạng ảnh", e.to_string())
        })?;
    let mut decoder = reader
        .into_decoder()
        .map_err(|e| AppError::with_detail("DECODE", "Không giải mã được ảnh", e.to_string()))?;
    let orientation = decoder
        .orientation()
        .map_err(|e| AppError::with_detail("DECODE", "Không đọc được hướng ảnh (EXIF)", e.to_string()))?;
    let mut img = DynamicImage::from_decoder(decoder)
        .map_err(|e| AppError::with_detail("DECODE", "Không giải mã được ảnh", e.to_string()))?;
    img.apply_orientation(orientation);
    let before_width = img.width();
    let before_height = img.height();

    if job.max_edge > 0 && (img.width() > job.max_edge || img.height() > job.max_edge) {
        img = img.resize(
            job.max_edge,
            job.max_edge,
            image::imageops::FilterType::Lanczos3,
        );
    }
    let after_width = img.width();
    let after_height = img.height();

    let (bytes, out_ext) = encode_image(&img, &job.format, job.quality)?;
    let out_path = build_output_path(src, job, out_ext);
    let written = write_unique(&out_path, &bytes)?;
    let after = bytes.len() as u64;

    Ok(OutputFile {
        source: src.to_string_lossy().into_owned(),
        output: written.to_string_lossy().into_owned(),
        before,
        after,
        before_width,
        before_height,
        after_width,
        after_height,
    })
}

pub(super) fn build_output_path(src: &Path, job: &ImageJob, out_ext: &str) -> PathBuf {
    let stem = src.file_stem().and_then(|s| s.to_str()).unwrap_or("anh");
    let suffix = if job.suffix.is_empty() {
        "_da-xu-ly"
    } else {
        job.suffix.as_str()
    };
    let file_name = format!("{stem}{suffix}.{out_ext}");
    let dir = match &job.output_dir {
        Some(d) if !d.is_empty() => PathBuf::from(d),
        _ => src
            .parent()
            .map(|p| p.to_path_buf())
            .unwrap_or_else(|| PathBuf::from(".")),
    };
    dir.join(file_name)
}

/// Ghép ảnh lên nền trắng (alpha blend) để xuất JPG không bị nền đen.
pub(super) fn flatten_to_rgb(img: &DynamicImage) -> image::RgbImage {
    let rgba = img.to_rgba8();
    let (w, h) = rgba.dimensions();
    let mut out = image::RgbImage::new(w, h);
    for (dst, src) in out.pixels_mut().zip(rgba.pixels()) {
        let a = src[3] as u32;
        if a == 255 {
            *dst = image::Rgb([src[0], src[1], src[2]]);
        } else {
            let inv = 255 - a;
            let r = (src[0] as u32 * a + 255 * inv) / 255;
            let g = (src[1] as u32 * a + 255 * inv) / 255;
            let b = (src[2] as u32 * a + 255 * inv) / 255;
            *dst = image::Rgb([r as u8, g as u8, b as u8]);
        }
    }
    out
}

/// Mã hóa ảnh theo định dạng đích (Strategy theo `format`): JPG (flatten nền trắng), PNG (giữ alpha), WebP (nếu build có crate `webp`).
pub(super) fn encode_image(
    img: &DynamicImage,
    format: &str,
    quality: u8,
) -> Result<(Vec<u8>, &'static str), AppError> {
    match format {
        "jpg" => {
            let rgb = flatten_to_rgb(img);
            let mut buf: Vec<u8> = Vec::new();
            let mut encoder = image::codecs::jpeg::JpegEncoder::new_with_quality(
                &mut buf,
                quality.clamp(1, 100),
            );
            encoder
                .encode_image(&DynamicImage::ImageRgb8(rgb))
                .map_err(|e| AppError::with_detail("ENCODE", "Không nén được ảnh JPG", e.to_string()))?;
            Ok((buf, "jpg"))
        }
        "png" => {
            let mut buf: Vec<u8> = Vec::new();
            img.write_to(&mut std::io::Cursor::new(&mut buf), ImageFormat::Png)
                .map_err(|e| AppError::with_detail("ENCODE", "Không ghi được ảnh PNG", e.to_string()))?;
            Ok((buf, "png"))
        }
        "webp" => encode_webp(img, quality),
        other => Err(AppError::new(
            "FORMAT",
            format!("Định dạng đầu ra không được hỗ trợ: {other}"),
        )),
    }
}

#[cfg(feature = "webp-lossy")]
fn encode_webp(img: &DynamicImage, quality: u8) -> Result<(Vec<u8>, &'static str), AppError> {
    let rgba = img.to_rgba8();
    let (w, h) = rgba.dimensions();
    let encoder = webp::Encoder::from_rgba(rgba.as_raw(), w, h);
    let mem = encoder.encode(quality.clamp(1, 100) as f32);
    Ok((mem.to_vec(), "webp"))
}

#[cfg(not(feature = "webp-lossy"))]
fn encode_webp(_img: &DynamicImage, _quality: u8) -> Result<(Vec<u8>, &'static str), AppError> {
    Err(AppError::new(
        "WEBP_UNAVAILABLE",
        "Bản build này chưa hỗ trợ xuất WebP (sẽ có ở v1.1)",
    ))
}
