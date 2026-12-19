# Giấy phép bên thứ ba (Third-party notices)

Mã nguồn của **LocalFolio / Giấy tờ gọn nhẹ** phát hành theo giấy phép **MIT** — xem [`LICENSE`](LICENSE).

Các thư viện và tài nguyên bên dưới được dùng trong app và giữ giấy phép riêng của tác giả gốc:

## Thư viện JavaScript (frontend)

| Thư viện | Giấy phép |
|---|---|
| `pdf-lib`, `@pdf-lib/fontkit` | MIT |
| `pdfjs-dist` (PDF.js) | Apache-2.0 — kèm giấy phép thành phần trong `public/pdfjs/**/LICENSE*` |
| `react`, `react-dom` | MIT |
| `@dnd-kit/core`, `@dnd-kit/sortable`, `@dnd-kit/utilities` | MIT |
| `@radix-ui/react-dialog` | MIT |
| `lucide-react` | ISC |
| `class-variance-authority` | Apache-2.0 |
| `clsx`, `tailwind-merge` | MIT |
| `@tauri-apps/api`, `@tauri-apps/plugin-dialog`, `@tauri-apps/plugin-opener` | MIT hoặc Apache-2.0 |

Công cụ build/dev (không phân phối trong app): `vite`, `vitest`, `tailwindcss`, `@tailwindcss/vite`, `@vitejs/plugin-react`, `@types/*` (MIT); `typescript`, `@tauri-apps/cli` (Apache-2.0 / MIT).

## Thư viện Rust (backend — `src-tauri/Cargo.lock`)

| Crate | Giấy phép |
|---|---|
| `tauri`, `tauri-plugin-dialog`, `tauri-plugin-opener` | MIT hoặc Apache-2.0 |
| `serde`, `serde_json` | MIT hoặc Apache-2.0 |
| `image` | MIT hoặc Apache-2.0 |
| `rayon` | MIT hoặc Apache-2.0 |
| `webp` (libwebp) | MIT (libwebp: BSD-3-Clause) |

Các crate phụ thuộc gián tiếp trong `Cargo.lock` giữ giấy phép riêng (MIT / Apache-2.0 / BSD / Zlib…).

## Font chữ (SIL Open Font License 1.1)

| Font | Dùng cho | Giấy phép |
|---|---|---|
| Be Vietnam Pro | giao diện, watermark, Sửa chữ PDF | SIL OFL 1.1 — `src/assets/fonts/OFL.txt` |
| Arimo (≈ Arial) | Sửa chữ PDF | SIL OFL 1.1 — `src/assets/fonts/OFL-Arimo.txt` |
| Tinos (≈ Times New Roman) | Sửa chữ PDF | SIL OFL 1.1 — `src/assets/fonts/OFL-Tinos.txt` |
| Cousine (≈ Courier New) | Sửa chữ PDF | SIL OFL 1.1 — `src/assets/fonts/OFL-Cousine.txt` |

## Dữ liệu PDF.js (`public/pdfjs/`)

`cmaps/`, `standard_fonts/`, `wasm/`, `iccs/` trích từ `pdfjs-dist` (Apache-2.0) kèm giấy phép của các thành phần: Foxit, Liberation, JBIG2, OpenJPEG, QuickJS, qcms… (xem các file `LICENSE*` tương ứng trong từng thư mục).
