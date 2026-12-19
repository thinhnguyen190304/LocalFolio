# GOAL — LocalFolio (v1)

App desktop Windows chạy **offline hoàn toàn** để xử lý giấy tờ & file hằng ngày (tên thân thiện: “Giấy tờ gọn nhẹ”).
Stack: **Tauri v2 + React + TypeScript + Rust**. Gồm **5 tính năng**: 4 tính năng v1 gốc + **Sửa chữ PDF** (bổ sung theo yêu cầu).

## 5 tính năng v1

1. **Ghép 2 mặt giấy tờ lên A4 + watermark** — chọn ảnh mặt trước/mặt sau (CCCD, BHYT, bằng lái…), preset bố cục in chuẩn (dọc 1:1, ngang 1:1, phóng to 1.4×), watermark chữ mờ chéo tiếng Việt (mặc định tắt), xuất PDF A4.
2. **Chỉnh trang PDF** — thêm nhiều PDF, thumbnail render lười, kéo-thả sắp xếp trang, xoay (cộng dồn góc gốc), xóa trang, tách theo khoảng (`1-3, 5`), watermark chữ mờ khi xuất/tách (mặc định tắt).
3. **Che thông tin nhạy cảm (redaction thật)** — vẽ khung che, rasterize **toàn bộ** tài liệu thành PDF mới tinh (không metadata/attachment), cảnh báo khi > 25 trang hoặc > 50 MB, chọn DPI 150/200/250, progress + Hủy, xem thử file xuất.
4. **Nén & đổi định dạng ảnh hàng loạt** — thả file/thư mục, Rust `image` + `rayon`, quality slider + giới hạn cạnh dài (preset hoặc tự nhập 16–30000 px), hiển thị kích thước px từng ảnh + bảng chi tiết trước→sau từng ảnh, xuất JPG/PNG (+ WebP lossy nếu build crate `webp` qua; không thì v1.1), progress + Hủy + lỗi từng file.

5. **Sửa chữ PDF** *(bổ sung theo yêu cầu)* — mở PDF, bấm vào đoạn chữ có sẵn để thay bằng chữ mới (che đoạn cũ bằng ô màu nền rồi viết chữ mới đè lên đúng baseline; để trống = chỉ xóa chữ) hoặc chọn "Thêm chữ" rồi bấm vào vị trí bất kỳ để chèn chữ mới (xuống dòng được). Ô soạn WYSIWYG kiểu Word: bôi đen → **B / I / cỡ chữ** cho từng phần; tự nhận phông gốc trong 4 phông cùng số đo (Arimo≈Arial, Tinos≈Times New Roman, Cousine≈Courier New, Be Vietnam Pro — đủ 4 kiểu thường/đậm/nghiêng/đậm-nghiêng), gộp dòng bị pdf.js tách mảnh, giữ đúng cỡ chữ gốc; watermark chữ mờ khi xuất PDF (mặc định tắt). Xuất PDF mới giữ nguyên phần còn lại; không reflow như Word; trang xoay sẵn ≠ 0° được cảnh báo; chữ cũ vẫn còn trong lớp text bên dưới ô che (dùng Redaction khi cần xóa vĩnh viễn).

## Quyết định đã khóa

| Hạng mục | Chốt |
|---|---|
| Nền tảng | Tauri v2 + React + TypeScript + Vite + Tailwind, Windows |
| PDF | `pdf-lib` + `@pdf-lib/fontkit` + font OFL tiếng Việt (Be Vietnam Pro); `pdfjs-dist` cho thumbnail & render |
| Ảnh | Rust `image` + `rayon`; input jpg/png/webp/bmp/gif/tiff, từ chối HEIC |
| File I/O | Không dùng `tauri-plugin-fs`; chỉ `tauri-plugin-dialog` + `tauri-plugin-opener` + custom Rust command + Raw IPC (`invoke` raw body + headers) |
| Kéo-thả | Native drag-drop của Tauri (`onDragDropEvent`), nhận file lẫn thư mục |
| Preview TN1 | SVG `viewBox="0 0 210 297"` (mm) + module `units.ts`/`cardLayout.ts` chung; SVG neo baseline giống pdf-lib |
| Chuẩn hóa ảnh TN1 | JS `createImageBitmap({ imageOrientation: 'from-image' })` + OffscreenCanvas → JPEG ≤ 2000px cạnh dài |
| Redaction | Rasterize toàn bộ, PDF mới, metadata rỗng; cảnh báo > 25 trang / 50 MB; progress + Hủy |
| An toàn | Không ghi đè file gốc; tên trùng tự thêm ` (2)`, ` (3)`; ghi file `create_new` |
| Mạng | Không gọi mạng ra ngoài, không telemetry |
| Phân phối | NSIS + portable `.exe`, WebView2 mặc định (chưa nhúng offlineInstaller) |

## Kiến trúc code

Feature-sliced + layered; domain thuần tách khỏi React (unit test được), container điều phối state, presentational chỉ hiển thị.

```
src/
  App.tsx                     # shell 5 tab (giữ state khi chuyển tab)
  features/
    card-a4/                  # TN1: CardA4Page + CardPreview (SVG A4)
    pdf-pages/                # TN2: PdfPagesPage + pdfPagesModel (domain) + SortablePageCard + PageThumb
    pdf-edit/                 # TN5: PdfEditPage + textEdit (domain/factory) + extractChunks + pdfEditExport
                              #      + useRichEditor (hook WYSIWYG) + EditOverlay + RichTextEditor
    redact/                   # TN3: RedactPage + redactExport (domain) + RedactViewer
    images/                   # TN4: ImagesPage + imageOptions (domain) + ImageListCard + ImageSummaryCard
  components/                 # UI dùng chung: PageHeader, OutputCard, PdfPreviewDialog, WatermarkPanel, ui/*
  lib/
    pdf/                      # Facade: pdfFile (mở + kiểm tra file gốc), pdfExport (Template Method + Strategy),
                              # pdfViewer (render trang), pdfMeta (metadata sạch), pdfColor (hex → RGB),
                              # pdfWatermark (watermark chữ mờ cho mọi trang PDF, bù góc xoay trang)
    hooks/useElementWidth.ts  # ResizeObserver
    units, cardLayout, cardPdf, fonts, normalizeImage, pdfjs, pageRange, textChunks,
    editorFonts, richText, ipc, errors, names, dragDrop, utils
  assets/fonts/*.ttf          # 4 phông × 4 kiểu (16 TTF OFL)
public/pdfjs/{cmaps,standard_fonts,wasm,iccs}/
src-tauri/src/
  commands/files.rs           # stat_file, read_file, write_file (create_new, không ghi đè)
  commands/images/mod.rs      # command Tauri: scan_images, process_images, cancel_job, app_capabilities
  commands/images/scan.rs     # quét file/thư mục + kích thước px từ header
  commands/images/pipeline.rs # Rayon pipeline: giải mã, EXIF, thu nhỏ, mã hóa theo format
  commands/images/tests.rs    # unit + fixture tests
  jobs.rs                     # registry job_id → AtomicBool, Channel tiến trình
```

Design pattern: **Facade** (`pdfFile`, `pdfExport`, `ipc`, `pdfjs`), **Template Method + Strategy** (`exportPdf(... build)` cho xuất PDF; `encode_image` theo format ở Rust), **Factory** (`createChunkEdit` / `createAddEdit` / `applyTextToEdit` trong `textEdit.ts`), **Adapter** (`ipc.ts`, `pdfjs.ts`, `extractChunks.ts`, `pdfEditExport.ts`), **Composition qua custom hooks** (`useRichEditor`, `useElementWidth`, `useTauriDragDrop`), **Container / Presentational** cho từng trang.

Rust command: `stat_file`, `read_file -> Response`, `write_file` (raw body + header `x-path`), `scan_images`, `process_images` (Channel progress, rayon trong `spawn_blocking`, threads = cores−1), `cancel_job`, `app_capabilities`.

## Workflow 6 bước

- **Bước 0 — Spike**: Tauri skeleton, dialog, drag-drop, raw IPC 100MB, pdf.js render, watermark tiếng Việt fontkit, Rust image EXIF, build `webp` (timebox) → chốt WebP v1 hay v1.1.
- **Bước 1 — Nền móng**: shell 4 tab, units/ipc/errors/names, font + pdf.js assets, fixtures, modal xem thử PDF.
- **Bước 2 — TN1** (Ghép 2 mặt A4 + watermark) — DoD: in A4 đúng kích thước, tiếng Việt đủ dấu, EXIF đúng chiều, HEIC báo lỗi, không ghi đè, preview khớp PDF.
- **Bước 3 — TN2** (Chỉnh trang PDF) — DoD: 100 trang mượt, PDF khóa bị chặn, tách đúng, file gốc không đổi, re-read file gốc lúc xuất (tránh ArrayBuffer detach).
- **Bước 4 — TN3** (Redaction) — DoD: không copy được chữ vùng che, metadata trống, Hủy không để lại file rác, 30 trang ổn định.
- **Bước 5 — TN4** (Nén ảnh) — DoD: 50 ảnh UI không đơ, Hủy ~1s, 1 ảnh hỏng không fail batch, EXIF đúng chiều, alpha flatten, GIF frame đầu, chặn > 100MP.
- **Bước 6 — Đóng gói & kiểm thử**: `tauri build` → NSIS + portable exe, test máy sạch, README.

## Fixtures tối thiểu

PDF khóa mật khẩu · PDF xoay 90° · PDF 80–100 trang · PDF scan 300 DPI · PDF có form điền sẵn · ảnh EXIF xoay 6 hướng · ảnh 12MP · PNG trong suốt · GIF động · WebP · HEIC · tên file tiếng Việt có dấu · tên trùng đuôi khác nhau · thư mục 50 ảnh lẫn file hỏng.

## v1.1 (không làm sớm)

Ép kích thước mục tiêu "dưới 1MB" (binary search) · kéo tự do thẻ CCCD · undo/redo nhiều bước · file log tự động `%LOCALAPPDATA%` · `offlineInstaller` WebView2 · xuất WebP nếu hoãn · redaction chế độ lai · watermark lặp nhiều dòng · cảnh báo PDF có chữ ký số.

---

## Trạng thái triển khai (18/12/2026)

- [x] **Bước 0 — Spike**: Tauri v2 + dialog + opener + native drag-drop; Raw IPC (`read_file` → `Response`, `write_file` nhận raw body + header `x-path`); pdf.js v6 render + fontkit tiếng Việt; Rust `image` + `rayon`; crate `webp` build được → **WebP lossy bật trong v1** (`app_capabilities.webpOutput = true`).
- [x] **Bước 1 — Nền móng**: shell 5 tab (giữ state khi chuyển tab), `units`/`cardLayout`/`pageRange`/`errors`/`names`/`ipc`, font Be Vietnam Pro (OFL), `public/pdfjs/*`, modal xem thử PDF, bộ fixtures + script tạo fixtures.
- [x] **Bước 2 — TN1 Ghép 2 mặt A4 + watermark**: chuẩn hóa ảnh JS (EXIF, ≤2000px, JPEG), preview SVG `viewBox 0 0 210 297`, 3 preset, watermark tiếng Việt neo baseline khớp pdf-lib (mặc định TẮT), xuất PDF A4, không ghi đè.
- [x] **Bước 3 — TN2 Chỉnh trang PDF**: thumbnail lười, `@dnd-kit` kéo-thả xuyên file, xoay cộng dồn, xóa trang, tách khoảng, watermark chữ mờ khi xuất/tách (mặc định tắt, bù góc xoay trang), chặn PDF mật khẩu/mã hóa (`getPermissions()`), đọc lại file gốc lúc xuất (tránh detach ArrayBuffer, phát hiện file gốc bị đổi/xóa).
- [x] **Bước 4 — TN3 Redaction**: viewer pdf.js, vẽ/xóa khung (toạ độ chuẩn hóa), DPI 150/200/250, cảnh báo >25 trang/50 MB, rasterize toàn bộ thành PDF mới (metadata rỗng), progress + Hủy, xem thử file xuất.
- [x] **Bước 5 — TN4 Nén & đổi ảnh**: quét file/thư mục, Rayon trong `spawn_blocking`, Channel progress, Hủy, lỗi từng file, JPG/PNG/WebP, quality + cạnh dài tối đa (preset hoặc tự nhập 16–30000 px, 0 = giữ nguyên), hiển thị kích thước px từng ảnh + số ảnh sẽ thu nhỏ, bảng chi tiết từng ảnh sau khi chạy (trước→sau, % giảm/tăng), cảnh báo khi đổi cài đặt mà chưa chạy lại, flatten alpha, EXIF, chặn >100MP, HEIC báo lỗi rõ, chống ghi đè ` (2)`.
- [x] **Bổ sung — TN5 Sửa chữ PDF**: bấm đoạn chữ có sẵn để thay/xóa (che nền + vẽ chữ mới đúng baseline), chế độ Thêm chữ (bấm vị trí bất kỳ, xuống dòng được), ô soạn WYSIWYG kiểu Word (bôi đen → B / I / cỡ chữ cho từng phần), tự nhận phông gốc trong 4 phông × 4 kiểu (Arimo≈Arial, Tinos≈Times, Cousine≈Courier, Be Vietnam Pro), gộp dòng bị tách mảnh, preview overlay SVG, khung chọn bao trọn ô che + chữ mới, xóa từng thay đổi / xóa cả trang / xóa tất cả, xuất PDF đã sửa (đọc lại file gốc, kiểm tra file chưa đổi, có watermark mặc định tắt), cảnh báo trang xoay sẵn, nhắc dùng Redaction nếu cần xóa vĩnh viễn.
- [x] **Bước 6 — Đóng gói**: `LocalFolio.exe` portable (~12 MB) + bộ cài NSIS `LocalFolio_0.1.0_x64-setup.exe` (~7,6 MB, cài per-user vào `%LOCALAPPDATA%\LocalFolio`). Kiểm thử: **98 unit test frontend** (13 file), **15 test Rust** (gồm fixtures thật, có test chất lượng/cạnh dài thay đổi output thật), **smoke 16/16**, **E2E 47/47** (CDP WebView2, ảnh chụp trong `smoke/`).
- [x] **Cập nhật 19/12**: bỏ ô "Tự thu cỡ chữ" ở Sửa chữ PDF (chữ luôn giữ đúng cỡ bạn chọn); watermark mặc định **TẮT** ở cả 3 tab xuất PDF; thêm watermark chữ mờ cho **Chỉnh trang PDF** (xuất + tách) và **Sửa chữ PDF** (xuất) dùng chung panel `WatermarkPanel` + `lib/pdf/pdfWatermark.ts` (tự bù góc xoay trang 90/180/270, căn giữa trang, font Be Vietnam Pro nhúng subset). Bộ cài đặt `publisher = thinhnguyen190304`, copyright + homepage; `THIRD_PARTY_NOTICES.md` có link git từng thư viện/font/thành phần PDF.js.
- [x] **Tổ chức lại mã nguồn (clean code + design pattern)**: tách domain thuần khỏi React (`textEdit`, `pdfPagesModel`, `redactExport`, `imageOptions`), tách presentational (`CardPreview`, `SortablePageCard`, `PageThumb`, `RedactViewer`, `EditOverlay`, `RichTextEditor`, `ImageListCard`, `ImageSummaryCard`), hook `useRichEditor`/`useElementWidth`; Facade `lib/pdf/pdfFile.ts` + `lib/pdf/pdfExport.ts` (Template Method + Strategy) dùng chung cho 4 tính năng xuất PDF; Factory cho `TextEdit`; tách Rust `commands/images.rs` thành `commands/images/{mod,scan,pipeline,tests}.rs`; xoá code chết (font đậm cũ, helper pdf.js/format không dùng); đổi tên thư mục dự án thành `LocalFolio`.
- [x] **Tổng duyệt cuối (19/12)**: rà soát toàn bộ file thừa/không dùng — xoá `public/{tauri,vite}.svg`, ảnh smoke cũ (`e2e-5h-mixed-bold`, `e2e-5j-bold-button`, `tab-4-images`), `CardFooter`, `DialogTrigger`/`DialogClose`, các variant `Button` không dùng (`secondary`, `destructive`, `lg`, `icon`), bỏ `export` thừa cho hằng/hàm chỉ dùng nội bộ, bỏ dependency Rust `serde_json` không dùng; làm sạch `.gitignore`; cập nhật README/GOAL/NOTE + release notes khớp bản build cuối.
- [ ] Kiểm tra thủ công còn lại: bấm Xuất PDF ở TN1/TN2/TN3 qua hộp thoại Save thật, in thử A4, test trên máy Windows sạch (WebView2).

### Ghi chú môi trường build trên máy này

Máy không có Visual Studio C++ Build Tools và không có quyền admin → đã cài **Rust toolchain GNU** (`stable-x86_64-pc-windows-gnu`, per-user) + **w64devkit** (gcc/dlltool/windres) tại `%LOCALAPPDATA%\w64devkit\w64devkit`, dùng `scripts/build-windows-gnu.ps1` để build. Khi có MSVC thì chỉ cần `npm run tauri build` bình thường.
