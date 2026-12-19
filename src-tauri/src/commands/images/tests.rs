//! Unit test cho phần xử lý ảnh thuần + test tích hợp với bộ fixtures thật trong `fixtures/`
//! (ảnh do scripts/make_fixtures_images.py tạo).

use super::pipeline::{build_output_path, encode_image, flatten_to_rgb, process_one, run_job};
use super::*;
use image::DynamicImage;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::atomic::AtomicBool;
use std::sync::{Arc, Mutex};

#[test]
fn flatten_alpha_on_white() {
    // 1 pixel trong suốt hoàn toàn (RGB đen, alpha 0) -> phải ra trắng, không phải đen.
    let img = DynamicImage::ImageRgba8(image::RgbaImage::from_pixel(
        1,
        1,
        image::Rgba([0, 0, 0, 0]),
    ));
    let rgb = flatten_to_rgb(&img);
    assert_eq!(rgb.get_pixel(0, 0).0, [255, 255, 255]);
    // Nửa trong suốt màu đen -> xám ~127
    let img2 = DynamicImage::ImageRgba8(image::RgbaImage::from_pixel(
        1,
        1,
        image::Rgba([0, 0, 0, 128]),
    ));
    let rgb2 = flatten_to_rgb(&img2);
    assert_eq!(rgb2.get_pixel(0, 0).0[0], 127);
}

#[test]
fn output_path_uses_suffix_and_output_dir() {
    let job = ImageJob {
        job_id: "j".into(),
        files: vec![],
        format: "jpg".into(),
        quality: 80,
        max_edge: 0,
        output_dir: None,
        suffix: "_da-xu-ly".into(),
    };
    let p = build_output_path(Path::new("C:/anh/hoa don.PNG"), &job, "jpg");
    assert_eq!(p, PathBuf::from("C:/anh/hoa don_da-xu-ly.jpg"));

    let job2 = ImageJob {
        output_dir: Some("C:/out".into()),
        suffix: "_nho".into(),
        ..job
    };
    let p2 = build_output_path(Path::new("C:/anh/hoa don.PNG"), &job2, "png");
    assert_eq!(p2, PathBuf::from("C:/out/hoa don_nho.png"));
}

#[test]
fn jpeg_encode_flattens_transparent_to_white() {
    let img = DynamicImage::ImageRgba8(image::RgbaImage::from_pixel(
        8,
        8,
        image::Rgba([0, 0, 0, 0]),
    ));
    let (bytes, ext) = encode_image(&img, "jpg", 90).unwrap();
    assert_eq!(ext, "jpg");
    let decoded = image::load_from_memory(&bytes).unwrap().to_rgb8();
    let px = decoded.get_pixel(0, 0).0;
    assert!(px[0] > 240 && px[1] > 240 && px[2] > 240, "pixel = {px:?}");
}

fn fixtures() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR")).join("..").join("fixtures")
}

fn tmp(name: &str) -> PathBuf {
    let dir = std::env::temp_dir().join(format!("gtgn-img-{name}-{}", std::process::id()));
    let _ = fs::remove_dir_all(&dir);
    fs::create_dir_all(&dir).unwrap();
    dir
}

fn job(format: &str, quality: u8, max_edge: u32, out_dir: &Path) -> ImageJob {
    ImageJob {
        job_id: "test-job".into(),
        files: vec![],
        format: format.into(),
        quality,
        max_edge,
        output_dir: Some(out_dir.to_string_lossy().into_owned()),
        suffix: "_test".into(),
    }
}

#[test]
fn exif_orientation_is_applied() {
    let out = tmp("exif");
    let res = process_one(&fixtures().join("anh-exif-xoay.jpg"), &job("jpg", 85, 0, &out)).unwrap();
    let img = image::open(&res.output).unwrap();
    assert_eq!(
        (img.width(), img.height()),
        (900, 560),
        "ảnh EXIF orientation 6 phải được xoay đúng chiều 900×560"
    );
    // Góc trên-trái của ảnh đúng chiều là dải xanh header (30, 60, 140)
    let px = img.to_rgb8().get_pixel(10, 10).0;
    assert!(px[2] > px[0] + 40, "góc trên-trái phải là màu xanh header, nhận {px:?}");
    let _ = fs::remove_dir_all(&out);
}

#[test]
fn transparent_png_to_jpg_gets_white_background() {
    let out = tmp("alpha");
    let res = process_one(&fixtures().join("png-trong-suot.png"), &job("jpg", 90, 0, &out)).unwrap();
    let img = image::open(&res.output).unwrap().to_rgb8();
    let px = img.get_pixel(5, 5).0; // góc ảnh vốn trong suốt
    assert!(px[0] > 245 && px[1] > 245 && px[2] > 245, "nền trong suốt phải thành trắng, nhận {px:?}");
    let _ = fs::remove_dir_all(&out);
}

#[test]
fn max_edge_resizes_12mp_image() {
    let out = tmp("resize");
    let res = process_one(&fixtures().join("anh-12mp.jpg"), &job("jpg", 80, 800, &out)).unwrap();
    let img = image::open(&res.output).unwrap();
    assert_eq!((img.width(), img.height()), (800, 600));
    assert!(res.after < res.before, "ảnh 12MP thu về 800px phải nhẹ hơn");
    let _ = fs::remove_dir_all(&out);
}

#[cfg(feature = "webp-lossy")]
#[test]
fn webp_output_is_valid_riff() {
    let out = tmp("webp");
    let res = process_one(&fixtures().join("anh-webp.webp"), &job("webp", 75, 0, &out)).unwrap();
    let bytes = fs::read(&res.output).unwrap();
    assert_eq!(&bytes[0..4], b"RIFF");
    assert_eq!(&bytes[8..12], b"WEBP");
    assert!(res.output.ends_with(".webp"));
    assert!(res.after < res.before, "WebP q75 phải nhẹ hơn ảnh gốc q85");
    let _ = fs::remove_dir_all(&out);
}

#[test]
fn webp_input_can_convert_to_jpg() {
    let out = tmp("webp2jpg");
    let res = process_one(&fixtures().join("anh-webp.webp"), &job("jpg", 85, 0, &out)).unwrap();
    let img = image::open(&res.output).unwrap();
    assert!(img.width() > 0);
    let _ = fs::remove_dir_all(&out);
}

#[test]
fn heic_and_corrupt_files_return_clear_errors() {
    let out = tmp("errors");
    let heic = process_one(&fixtures().join("anh-heic.heic"), &job("jpg", 80, 0, &out)).unwrap_err();
    assert_eq!(heic.code, "HEIC");
    assert!(heic.message.contains("HEIC"));
    let broken = process_one(&fixtures().join("thu-muc-anh").join("hong.jpg"), &job("jpg", 80, 0, &out)).unwrap_err();
    assert!(!broken.message.is_empty());
    let _ = fs::remove_dir_all(&out);
}

#[test]
fn scan_images_finds_folder_entries_including_heic_hint() {
    let entries = scan_images(fixtures().join("thu-muc-anh").to_string_lossy().into_owned(), true).unwrap();
    assert!(entries.len() >= 48, "entries = {}", entries.len());
    assert!(entries.iter().any(|e| e.name == "hong.jpg" && e.supported));
    assert!(entries.iter().any(|e| e.name == "anh-heic.heic" && !e.supported));
    assert!(entries.iter().any(|e| e.name == "a.jpg"));
    assert!(entries.iter().any(|e| e.name == "a.png"));
    // Kích thước pixel đọc từ header để UI hiển thị và biết ảnh nào sẽ thu nhỏ
    let a_jpg = entries.iter().find(|e| e.name == "a.jpg").unwrap();
    assert_eq!((a_jpg.width, a_jpg.height), (640, 420));
    let heic = entries.iter().find(|e| e.name == "anh-heic.heic").unwrap();
    assert_eq!((heic.width, heic.height), (0, 0));
}

#[test]
fn quality_and_max_edge_actually_change_output() {
    let src = fixtures().join("anh-12mp.jpg");
    let out_low = tmp("q-low");
    let out_high = tmp("q-high");
    let out_small = tmp("q-small");

    let low = process_one(&src, &job("jpg", 20, 0, &out_low)).unwrap();
    let high = process_one(&src, &job("jpg", 92, 0, &out_high)).unwrap();
    assert!(
        low.after < high.after,
        "chất lượng 20 ({}) phải cho file nhỏ hơn chất lượng 92 ({})",
        low.after,
        high.after
    );
    assert_eq!((low.before_width, low.before_height), (4000, 3000));
    assert_eq!((low.after_width, low.after_height), (4000, 3000));

    let small = process_one(&src, &job("jpg", 80, 800, &out_small)).unwrap();
    assert_eq!((small.before_width, small.before_height), (4000, 3000));
    assert_eq!((small.after_width, small.after_height), (800, 600));
    assert!(
        small.after < low.after,
        "thu nhỏ cạnh dài về 800px ({}) phải nhỏ hơn ảnh gốc q20 ({})",
        small.after,
        low.after
    );
    let _ = fs::remove_dir_all(&out_low);
    let _ = fs::remove_dir_all(&out_high);
    let _ = fs::remove_dir_all(&out_small);
}

#[test]
fn run_job_handles_mixed_batch_collisions_and_progress() {
    let out = tmp("batch");
    let many = fixtures().join("thu-muc-anh");
    let mut j = job("jpg", 80, 0, &out);
    j.files = vec![
        many.join("a.jpg").to_string_lossy().into_owned(),
        many.join("a.png").to_string_lossy().into_owned(),
        many.join("hong.jpg").to_string_lossy().into_owned(),
        fixtures().join("anh-heic.heic").to_string_lossy().into_owned(),
        fixtures().join("gif-dong.gif").to_string_lossy().into_owned(),
    ];

    let progress: Mutex<Vec<ImageProgress>> = Mutex::new(Vec::new());
    let summary = run_job(j, Arc::new(AtomicBool::new(false)), |p| {
        progress.lock().unwrap().push(p);
    })
    .unwrap();

    assert_eq!(summary.total, 5);
    assert_eq!(summary.succeeded, 3);
    assert_eq!(summary.failed, 2);
    assert!(!summary.cancelled);
    assert_eq!(progress.lock().unwrap().len(), 5);
    // a.jpg và a.png cùng ra tên a_test.jpg -> file thứ hai phải được đổi tên, không ghi đè
    let names: Vec<String> = summary
        .outputs
        .iter()
        .map(|o| Path::new(&o.output).file_name().unwrap().to_string_lossy().into_owned())
        .collect();
    assert!(names.iter().any(|n| n == "a_test.jpg"), "names = {names:?}");
    assert!(names.iter().any(|n| n == "a_test (2).jpg"), "names = {names:?}");
    assert!(names.iter().any(|n| n == "gif-dong_test.jpg"), "names = {names:?}");
    assert!(summary.errors.iter().any(|e| e.message.contains("HEIC")));
    assert_eq!(fs::read_dir(&out).unwrap().count(), 3);
    let _ = fs::remove_dir_all(&out);
}

#[test]
fn run_job_stops_when_cancelled() {
    let out = tmp("cancel");
    let many = fixtures().join("thu-muc-anh");
    let mut j = job("jpg", 80, 0, &out);
    j.files = (1..=20)
        .map(|i| many.join(format!("anh-{i:02}.jpg")).to_string_lossy().into_owned())
        .collect();
    let summary = run_job(j, Arc::new(AtomicBool::new(true)), |_| {}).unwrap();
    assert!(summary.cancelled);
    assert_eq!(summary.succeeded, 0);
    assert_eq!(fs::read_dir(&out).unwrap().count(), 0);
    let _ = fs::remove_dir_all(&out);
}
