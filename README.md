# Giấy tờ gọn nhẹ (v1)

App desktop Windows chạy **offline hoàn toàn** để xử lý giấy tờ & file hằng ngày.
Xây bằng **Tauri v2 + React + TypeScript + Rust** — file không rời khỏi máy, không tài khoản, không cần internet.

## 5 tính năng v1

| Tính năng | Mô tả |
|---|---|
| **Ghép 2 mặt giấy tờ lên A4** | Chọn ảnh mặt trước/sau (CCCD, BHYT, bằng lái…), preset bố cục in chuẩn (dọc 1:1, ngang 1:1, phóng to 1.4×), watermark chữ mờ chéo tiếng Việt, xuất PDF A4. Preview SVG dùng chung toạ độ mm với PDF. |
| **Chỉnh trang PDF** | Ghép nhiều PDF, thumbnail render lười, kéo-thả sắp xếp trang (kể cả xuyên file), xoay cộng dồn góc gốc, xóa trang, tách theo khoảng (`1-3, 5`). Chặn PDF có mật khẩu / mã hóa. |
| **Sửa chữ PDF** | Mở PDF, bấm vào một đoạn chữ có sẵn để **thay bằng chữ mới** (che đoạn cũ bằng ô màu nền rồi viết chữ mới đè lên đúng baseline; để trống = chỉ xóa chữ) hoặc chọn **Thêm chữ** rồi bấm vào vị trí bất kỳ để chèn chữ mới. Ô **Chữ mới** soạn trực tiếp kiểu Word (WYSIWYG): **bôi đen chữ** trong khung rồi bấm **B** (in đậm), **I** (in nghiêng) hoặc chọn **cỡ chữ** để định dạng riêng phần đó (vd “chào” đậm, “bạn” thường/nghiêng/cỡ khác); không bôi đen gì thì B / I / cỡ chữ áp cho cả đoạn. **Tự nhận phông gốc** của dòng (Arial→Arimo, Times New Roman→Tinos, Courier→Cousine, Be Vietnam Pro — cùng số đo, đủ 4 kiểu thường/đậm/nghiêng/đậm-nghiêng) + tự nhận đậm/nghiêng nếu dòng gốc đậm/nghiêng; cỡ chữ mặc định = đúng cỡ chữ gốc (không tự thu nhỏ; ô **Tự thu cỡ chữ** mặc định tắt, chỉ thu khi tự tick). Tự gộp các mảnh chữ cùng dòng mà pdf.js tách rời (vd “Kính g” + “ửi:”, hay “n ă m” do giãn chữ) thành một dòng liền để bấm/sửa cả dòng; **rê chuột lên trang thấy trước dòng sẽ chọn**; khung chọn bao trọn cả chữ mới tràn ra ngoài ô che cũ. Xuất PDF mới giữ nguyên phần còn lại; file gốc không đổi. Trang xoay sẵn được cảnh báo (chưa sửa trực tiếp). |
| **Che thông tin nhạy cảm (redaction thật)** | Vẽ khung che lên trang, xuất **PDF mới tinh** chỉ gồm ảnh raster của toàn bộ trang (không metadata, form, attachment) → chữ bên dưới khung che bị xóa hẳn, không thể bôi đen copy. Cảnh báo khi > 25 trang hoặc > 50 MB; chọn DPI 150/200/250; progress + Hủy. |
| **Nén & đổi định dạng ảnh hàng loạt** | Thả file/thư mục ảnh, Rust `image` + `rayon` xử lý đa luồng: JPG/PNG (+ WebP lossy nếu build crate `webp`), quality slider, cạnh dài tối đa (preset 2560/1920/1280/800 px hoặc **tự nhập 16–30000 px**, 0 = giữ nguyên), hiển thị kích thước px từng ảnh + số ảnh sẽ thu nhỏ, **bảng chi tiết từng ảnh sau khi chạy** (kích thước trước→sau, dung lượng trước→sau, % giảm/tăng), cảnh báo khi đổi cài đặt mà chưa chạy lại, progress + Hủy, lỗi từng file không làm hỏng cả batch. |

Quy tắc an toàn: **không bao giờ ghi đè file gốc** (tên trùng tự thêm ` (2)`, ` (3)`), mọi thao tác ghi file đi qua Rust (`create_new`).

## Yêu cầu hệ thống

- Windows 10 (đã cập nhật Edge/WebView2) hoặc Windows 11.
- **WebView2 Runtime** — Windows 11 có sẵn; Windows 10 đã cập nhật Microsoft Edge thường có sẵn. Bộ cài NSIS sẽ tự tải WebView2 nếu máy thiếu (cần internet đúng lúc cài). Muốn bản cài offline hoàn toàn thì đổi `bundle.windows.webviewInstallMode` sang `offlineInstaller` khi build (xem v1.1).

## Cấu trúc project & design pattern

Kiến trúc **feature-sliced + layered**: mỗi tính năng gồm domain thuần (không phụ thuộc React, unit test được), hook/container điều phối state và component presentational chỉ lo hiển thị; `lib/` là lớp dùng chung.

```
src/                         # React + TypeScript
  App.tsx                    # shell 5 tab (giữ state khi chuyển tab)
  components/                # UI dùng chung: PageHeader, OutputCard, PdfPreviewDialog, ui/*
  features/
    card-a4/
      CardA4Page.tsx         # container: state + chuẩn hóa ảnh + xuất PDF
      CardPreview.tsx        # presentational: SVG xem trước A4 (viewBox mm)
    pdf-pages/
      PdfPagesPage.tsx       # container
      pdfPagesModel.ts       # domain thuần: tạo trang, xoay, kéo-thả, lọc file nguồn
      SortablePageCard.tsx   # presentational: thẻ trang kéo-thả (@dnd-kit)
      PageThumb.tsx          # render thumbnail lười (IntersectionObserver)
    pdf-edit/
      PdfEditPage.tsx        # container: state + điều phối
      textEdit.ts            # domain: mô hình TextEdit + factory replace/delete/add + đo & thu cỡ chữ
      extractChunks.ts       # adapter pdf.js: bóc chữ thành dòng liền mạch
      pdfEditExport.ts       # vẽ các thay đổi lên PDF gốc (pdf-lib + fontkit)
      useRichEditor.ts       # hook: logic ô soạn thảo WYSIWYG kiểu Word (contenteditable)
      EditOverlay.tsx        # presentational: lớp phủ chọn đoạn + SVG thay đổi
      RichTextEditor.tsx     # presentational: thanh B / I / cỡ chữ + khung soạn
    redact/
      RedactPage.tsx         # container
      redactExport.ts        # domain: rasterize + tô đen khung che + metadata rỗng
      RedactViewer.tsx       # presentational: khung xem + vẽ/xóa khung che
    images/
      ImagesPage.tsx         # container
      imageOptions.ts        # domain thuần: preset, quy đổi cạnh dài tối đa, đếm ảnh thu nhỏ
      ImageListCard.tsx      # presentational: danh sách ảnh
      ImageSummaryCard.tsx   # presentational: kết quả sau khi chạy
  lib/
    pdf/
      pdfFile.ts             # Facade: mở PDF local (chặn mã hóa) + đọc lại file gốc đã kiểm tra
      pdfExport.ts           # Template Method + Strategy: hỏi nơi lưu → build() → ghi file không ghi đè
      pdfViewer.ts           # render trang PDF lên canvas cho khung xem (zoom, chặn 4200px, AbortSignal)
      pdfMeta.ts / pdfColor.ts # metadata sạch + đổi màu hex → RGB
    hooks/useElementWidth.ts # ResizeObserver → bề rộng khung xem
    units.ts                 # mmToPt, A4_MM, mmTopToPdfY
    cardLayout.ts / cardPdf.ts # preset bố cục + watermark (mm) dùng chung preview & PDF
    fonts.ts                 # Be Vietnam Pro (OFL) — đo chữ & nhúng font
    normalizeImage.ts        # createImageBitmap + OffscreenCanvas → JPEG ≤ 2000px
    pdfjs.ts                 # adapter pdf.js: worker + cmaps + mở/giải phóng tài liệu + JPEG bytes
    textChunks.ts / editorFonts.ts / richText.ts # mô hình chữ cho Sửa chữ PDF
    pageRange.ts / names.ts / ipc.ts / dragDrop.ts / errors.ts / utils.ts
  assets/fonts/              # 4 phông × 4 kiểu (16 TTF OFL)
public/pdfjs/                # cmaps, standard_fonts, wasm, iccs (copy từ pdfjs-dist)
src-tauri/                   # Rust backend
  src/commands/files.rs      # stat_file, read_file, write_file (Raw IPC + header x-path, create_new)
  src/commands/images/mod.rs # command Tauri: scan_images, process_images, cancel_job, app_capabilities
  src/commands/images/scan.rs     # quét file/thư mục, kích thước px từ header ảnh
  src/commands/images/pipeline.rs # Rayon pipeline: giải mã, EXIF, thu nhỏ, mã hóa theo format
  src/commands/images/tests.rs    # unit + fixture tests
  src/jobs.rs / error.rs / lib.rs
  capabilities/default.json  # chỉ dialog + opener reveal (không dùng fs plugin)
```

Design pattern đã áp dụng (chọn theo đúng chỗ đau của bài, không ép khuôn):

- **Facade** — `lib/pdf/pdfFile.ts` (`openLocalPdf`, `readVerifiedSource`) và `lib/pdf/pdfExport.ts` (`exportPdf`) gom chuỗi bước Tauri IPC + pdf.js + pdf-lib + kiểm tra file gốc vào một cửa duy nhất; 4 trang tính năng không còn lặp lại logic mở / ghi / kiểm tra file.
- **Template Method + Strategy** — `exportPdf({ dialogTitle, sourcePath, suffix, onStart, onProgress, build })`: khung xuất PDF (hỏi nơi lưu → bật tiến trình → ghi file mới) cố định, còn `build(report)` là chiến lược riêng của từng tính năng (ghép trang, rasterize che thông tin, vẽ chữ đã sửa). Ở Rust, `encode_image` chọn chiến lược mã hóa theo `format` (JPG / PNG / WebP).
- **Factory** — `textEdit.ts`: `createChunkEdit` (replace / delete), `createAddEdit`, `applyTextToEdit` giữ mọi bất biến của thay đổi chữ (kind, toạ độ neo, ô che) ở một chỗ.
- **Adapter** — `ipc.ts` (Tauri IPC / dialog / opener), `pdfjs.ts` (pdf.js), `extractChunks.ts` (chữ pdf.js → `TextChunk`), `pdfEditExport.ts` (`TextEdit` → pdf-lib).
- **Composition (custom hooks)** — `useRichEditor` (ô soạn WYSIWYG), `useElementWidth` (ResizeObserver), `useTauriDragDrop` (native drag-drop): tái dùng logic có state, không cần kế thừa.
- **Container / Presentational** — mỗi trang tách phần điều phối state khỏi component chỉ hiển thị (`CardPreview`, `SortablePageCard`, `RedactViewer`, `EditOverlay`, `RichTextEditor`, `ImageListCard`, `ImageSummaryCard`); domain thuần tách khỏi React để unit test nhanh, không cần DOM.

## Chạy dev

Yêu cầu: Node.js LTS, Rust (MSVC toolchain khuyến nghị trên Windows), VS C++ Build Tools.

```powershell
npm install
npm run tauri dev
```

Kiểm thử & build frontend:

```powershell
npm test          # vitest: 91 unit test (units, cardLayout, cardPdf, pageRange, names, textChunks, editorFonts, richText, pdfColor, textEdit, pdfPagesModel, redactExport, imageOptions)
npm run build     # tsc --noEmit + vite build
```

## Build bản phát hành (.exe + bộ cài NSIS)

```powershell
npm run tauri build
```

Kết quả:
- `src-tauri/target/release/giay-to-gon-nhe.exe` — bản portable (font, cmaps, giao diện web đã nhúng trong exe; dữ liệu WebView2 nằm ở `%LOCALAPPDATA%`).
- `src-tauri/target/release/bundle/nsis/Giay to gon nhe_0.1.0_x64-setup.exe` — bộ cài NSIS.

> **Ghi chú WebP lossy:** tính năng xuất WebP dùng crate `webp` (libwebp C). Nếu môi trường không build được C, build với `--no-default-features` (Rust) để dùng phương án B: vẫn **đọc** được WebP, chỉ xuất JPG/PNG; UI tự ẩn lựa chọn WebP qua command `app_capabilities`.
>
> **Ghi chú toolchain GNU (chỉ khi không có MSVC):** build bằng `x86_64-pc-windows-gnu` cần `dlltool`/`windres` (vd w64devkit) trong PATH, `CC_x86_64_pc_windows_gnu`/`AR_x86_64_pc_windows_gnu`, và `CARGO_TARGET_X86_64_PC_WINDOWS_GNU_LINKER=rust-lld` (để không link nhầm gcc ngoài). Trên máy có Visual Studio Build Tools thì chỉ cần `npm run tauri build` bình thường.

## Giới hạn đã biết của v1

- **Sửa chữ PDF** là kiểu "che nền + viết đè" (không reflow/xuống dòng tự động như Word); font gốc của file không được nhúng lại — app thay bằng font cùng số đo gần nhất (Arimo≈Arial, Tinos≈Times New Roman, Cousine≈Courier New, Be Vietnam Pro) nên chữ thường khớp, font lạ sẽ hơi khác (có thể chọn tay 1 trong 4 phông); chữ cũ vẫn còn trong lớp text bên dưới ô che (muốn xóa vĩnh viễn hãy dùng tab Che thông tin); trang có góc xoay sẵn ≠ 0° chưa sửa trực tiếp được; PDF có form điền sẵn (AcroForm) chưa có giao diện điền form riêng.
- Chưa nén PDF lossless (để v2).
- PDF có mật khẩu hoặc có mã hóa (kể cả chỉ cấm copy) bị chặn ở Tính năng 2 & 3 — cần lưu lại bản không mã hóa.
- Ảnh HEIC/HEIF chưa hỗ trợ (báo lỗi rõ ràng); ảnh GIF động chỉ lấy frame đầu.
- Redaction rasterize **toàn bộ** tài liệu (an toàn nhất, không sót dữ liệu ẩn) → file to hơn, mất text; tài liệu > 25 trang / 50 MB sẽ hỏi xác nhận.
- Chưa có offlineInstaller WebView2 nhúng sẵn (~130 MB) — bản cài mặc định tải WebView2 nếu thiếu.
- Chưa ký số code signing → Windows SmartScreen có thể cảnh báo khi tải file từ internet.

## Kiểm thử & fixtures

```powershell
npm test                 # 91 unit test frontend (12 file — gồm domain thuần pdf-edit, pdf-pages, redact, images)
cargo test --lib         # 15 test Rust (files + pipeline ảnh với fixtures thật)
```

- Bộ fixtures mẫu nằm ở `fixtures/` (PDF hợp đồng có tiếng Việt, PDF xoay 90°, PDF 30 trang, PDF có form, PDF khóa mật khẩu `1234`, PDF cấm copy, ảnh EXIF xoay, PNG trong suốt, GIF động, WebP, HEIC giả, thư mục 51 ảnh lẫn file hỏng). Tạo lại bằng:
  - `node scripts/make_fixtures_pdf.mjs`
  - `python scripts/make_fixtures_images.py` (cần Pillow)
  - `python scripts/make_fixtures_encrypted.py` (cần pypdf)
- Smoke test & E2E qua CDP WebView2 (chụp ảnh vào `smoke/`, mô phỏng thả file, thao tác UI; các nút mở hộp thoại Save/Open gốc của Windows thì kiểm tra thủ công):
  ```powershell
  $env:WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS = "--remote-debugging-port=9222"
  Start-Process .\src-tauri\target\release\giay-to-gon-nhe.exe
  node scripts/smoke-test.mjs   # 16 kiểm tra: 5 tab, IPC, raw bytes, ghi file không ghi đè, ô tự nhập cạnh dài tối đa...
  node scripts/e2e-test.mjs     # 44 kiểm tra: thả file, thao tác UI, chạy thật TN4 (Rust + Channel), sửa chữ PDF...
  ```
  > Lưu ý: luôn để mã test trong file `.mjs` rồi chạy `node ten-file.mjs`; **đừng nhúng mã JS gọi CDP (`fetch http://127.0.0.1:9222` + `WebSocket`) vào lệnh PowerShell inline** — Windows Defender có thể báo nhầm `Trojan:Win32/ClickFix` theo mẫu hành vi (đã từng xảy ra khi phát triển, chỉ là false positive trên dòng lệnh test, không phải file của app).
- Trên máy không có MSVC: `powershell -ExecutionPolicy Bypass -File scripts\build-windows-gnu.ps1` (cần w64devkit, xem ghi chú phía trên).

## v1.1 (để sau)

Ép kích thước mục tiêu "dưới 1MB" (binary search) · kéo tự do thẻ CCCD · undo/redo nhiều bước · file log tự động `%LOCALAPPDATA%` · `offlineInstaller` WebView2 · xuất WebP nếu hoãn · redaction chế độ lai · watermark lặp nhiều dòng · cảnh báo PDF có chữ ký số.

## Giấy phép thư viện

`pdf-lib` (MIT) · `@pdf-lib/fontkit` (MIT) · `pdfjs-dist` (Apache-2.0) · `@dnd-kit` (MIT) · `image` (MIT/Apache-2.0) · `rayon` (MIT/Apache-2.0) · `webp`/libwebp (MIT / BSD-3) · Tauri (MIT/Apache-2.0) · font Be Vietnam Pro (SIL OFL 1.1, xem `src/assets/fonts/OFL.txt`).
