# LocalFolio

Bộ công cụ xử lý giấy tờ & file **offline hoàn toàn** trên Windows (Tauri v2 + React + TypeScript + Rust) — tên thân thiện: “Giấy tờ gọn nhẹ”. File không rời khỏi máy, không tài khoản, không cần internet.

Giấy phép mã nguồn: **MIT** ([`LICENSE`](LICENSE)) · © 2026 ThinhNguyen.

## Tải về

Bản phát hành mới nhất nằm ở mục **[Releases](../../releases/latest)**:

| File | Dùng khi nào |
|---|---|
| `LocalFolio_0.1.0_portable.exe` | Bản portable — tải về chạy ngay, không cần cài. |
| `LocalFolio_0.1.0_x64-setup.exe` | Bộ cài NSIS cho Windows 10/11 64-bit — cài riêng cho user hiện tại vào `%LOCALAPPDATA%\LocalFolio` (không cần quyền admin), có shortcut Start Menu + mục gỡ cài trong Settings. |

Yêu cầu: Windows 10/11 64-bit + **WebView2 Runtime** (Windows 11 có sẵn; bộ cài tự tải WebView2 nếu máy thiếu).

## Tính năng

| Tab | Làm được gì |
|---|---|
| **Ghép 2 mặt A4** | Ảnh CCCD/BHYT/bằng lái → PDF A4 đúng kích thước thật (3 preset), watermark chữ mờ tiếng Việt (mặc định tắt, tự bật khi cần), xem trước SVG khớp bản in. |
| **Chỉnh trang PDF** | Ghép nhiều PDF, kéo-thả đổi thứ tự trang, xoay, xóa, tách theo khoảng (`1-3, 5`), watermark chữ mờ khi xuất/tách (mặc định tắt). Chặn PDF khóa / mã hóa. |
| **Sửa chữ PDF** | Bấm đoạn chữ để thay / xóa (che nền + viết đè) hoặc “Thêm chữ”. Ô soạn kiểu Word: bôi đen → **B / I / cỡ chữ** cho từng phần; tự nhận phông gốc (Arial / Times / Courier / Be Vietnam Pro), gộp dòng bị tách mảnh, giữ đúng cỡ chữ gốc; watermark chữ mờ khi xuất PDF (mặc định tắt). |
| **Che thông tin** | Vẽ khung đen rồi xuất PDF mới chỉ gồm ảnh raster (metadata rỗng) — chữ dưới khung bị xóa hẳn, không copy được. DPI 150/200/250, progress + Hủy. |
| **Nén & đổi ảnh** | Thả file / thư mục ảnh, Rust + Rayon xử lý song song: JPG / PNG / WebP, quality, cạnh dài tối đa (preset hoặc tự nhập 16–30000 px), bảng chi tiết trước→sau từng ảnh, Hủy giữa chừng. |

**An toàn:** không bao giờ ghi đè file gốc (trùng tên tự thêm ` (2)`, ` (3)`); mọi thao tác ghi file đi qua Rust (`create_new`).

## Chạy & kiểm thử

Yêu cầu dev: Node.js LTS, Rust, VS C++ Build Tools (hoặc toolchain GNU + `scripts\build-windows-gnu.ps1`).

```powershell
npm install
npm run tauri dev     # chạy dev
npm test              # 98 unit test frontend (vitest)
npm run build         # tsc --noEmit + vite build
npm run tauri build   # ra src-tauri/target/release/LocalFolio.exe + bộ cài NSIS LocalFolio_0.1.0_x64-setup.exe
cargo test --lib      # 15 test Rust (chạy trong src-tauri)
```

Kiểm thử app đã build qua CDP WebView2: `scripts/smoke-test.mjs` (16 kiểm tra) và `scripts/e2e-test.mjs` (47 kiểm tra) — chi tiết trong `smoke/NOTE.md`. Fixtures tạo lại bằng các script trong `scripts/`.

## Cấu trúc & kiến trúc

```
src/
  features/<tính năng>/   # domain thuần (textEdit, pdfPagesModel, redactExport, imageOptions)
                          # + container (XxxPage.tsx) + presentational (CardPreview, EditOverlay…)
  lib/pdf/                # Facade: pdfFile (mở + kiểm tra file gốc), pdfExport (Template Method + Strategy),
                          # pdfViewer, pdfMeta, pdfColor, pdfWatermark (watermark chữ mờ cho mọi trang PDF)
  lib/                    # units, cardLayout, cardPdf, fonts, pdfjs, ipc, textChunks, editorFonts, richText…
  components/             # UI dùng chung: PageHeader, OutputCard, PdfPreviewDialog, WatermarkPanel, ui/*
  assets/fonts/           # 4 phông × 4 kiểu (16 TTF OFL)
src-tauri/src/            # Rust: commands/files.rs, commands/images/{mod,scan,pipeline,tests}.rs, jobs.rs
```

Chi tiết kiến trúc, quyết định kỹ thuật & lộ trình: xem [`GOAL.md`](GOAL.md).

## Giới hạn đã biết

- Sửa chữ PDF kiểu “che nền + viết đè”, không reflow; font gốc thay bằng font cùng số đo (Arimo≈Arial, Tinos≈Times New Roman, Cousine≈Courier, Be Vietnam Pro); chữ cũ vẫn còn trong lớp text (muốn xóa vĩnh viễn dùng tab Che thông tin); trang xoay sẵn ≠ 0° chưa sửa trực tiếp.
- PDF có mật khẩu / mã hóa bị chặn ở Chỉnh trang PDF, Sửa chữ, Che thông tin.
- Ảnh HEIC/HEIF chưa hỗ trợ (báo lỗi rõ); GIF động chỉ lấy frame đầu.
- Che thông tin rasterize toàn bộ tài liệu → file to hơn, mất text; > 25 trang / 50 MB sẽ hỏi xác nhận.
- Chưa ký số code signing → SmartScreen có thể cảnh báo khi tải từ internet.

## Giấy phép

Mã nguồn dự án phát hành theo giấy phép **MIT** — xem [`LICENSE`](LICENSE) (© 2026 ThinhNguyen).

Thư viện & tài nguyên bên thứ ba giữ giấy phép riêng: `pdf-lib` / `@pdf-lib/fontkit` (MIT) · `pdfjs-dist` (Apache-2.0) · `@dnd-kit` (MIT) · `lucide-react` (ISC) · `image` / `rayon` / Tauri (MIT hoặc Apache-2.0) · `webp` / libwebp (MIT / BSD-3) · font Be Vietnam Pro, Arimo, Tinos, Cousine (SIL OFL 1.1, `src/assets/fonts/OFL*.txt`). Chi tiết đầy đủ: [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md).
