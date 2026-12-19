# Giấy phép bên thứ ba (Third-party notices)

Mã nguồn của **LocalFolio** phát hành theo giấy phép **MIT** — xem [`LICENSE`](LICENSE) · repo: https://github.com/thinhnguyen190304/LocalFolio

Các thư viện và tài nguyên bên dưới được dùng trong app và giữ giấy phép riêng của tác giả gốc (kèm link git/nguồn của từng cái):

## Thư viện JavaScript (frontend)

| Thư viện | Giấy phép | Nguồn (git) |
|---|---|---|
| `pdf-lib` | MIT | https://github.com/Hopding/pdf-lib |
| `@pdf-lib/fontkit` | MIT | https://github.com/Hopding/fontkit |
| `pdfjs-dist` (PDF.js) | Apache-2.0 | https://github.com/mozilla/pdf.js |
| `react`, `react-dom` | MIT | https://github.com/facebook/react |
| `@dnd-kit/core`, `@dnd-kit/sortable`, `@dnd-kit/utilities` | MIT | https://github.com/clauderic/dnd-kit |
| `@radix-ui/react-dialog` | MIT | https://github.com/radix-ui/primitives |
| `lucide-react` | ISC | https://github.com/lucide-icons/lucide |
| `class-variance-authority` | Apache-2.0 | https://github.com/joe-bell/cva |
| `clsx` | MIT | https://github.com/lukeed/clsx |
| `tailwind-merge` | MIT | https://github.com/dcastil/tailwind-merge |
| `@tauri-apps/api` | MIT hoặc Apache-2.0 | https://github.com/tauri-apps/tauri |
| `@tauri-apps/plugin-dialog`, `@tauri-apps/plugin-opener` | MIT hoặc Apache-2.0 | https://github.com/tauri-apps/plugins-workspace |

Công cụ build/dev (không phân phối trong app): `vite` (https://github.com/vitejs/vite) · `vitest` (https://github.com/vitest-dev/vitest) · `tailwindcss`, `@tailwindcss/vite` (https://github.com/tailwindlabs/tailwindcss) · `@vitejs/plugin-react` (https://github.com/vitejs/vite-plugin-react) · `@types/node`, `@types/react`, `@types/react-dom` (https://github.com/DefinitelyTyped/DefinitelyTyped) — MIT; `typescript` (https://github.com/microsoft/TypeScript), `@tauri-apps/cli` (https://github.com/tauri-apps/tauri) — Apache-2.0 / MIT.

## Thư viện Rust (backend — `src-tauri/Cargo.lock`)

| Crate | Giấy phép | Nguồn (git) |
|---|---|---|
| `tauri` | MIT hoặc Apache-2.0 | https://github.com/tauri-apps/tauri |
| `tauri-plugin-dialog`, `tauri-plugin-opener` | MIT hoặc Apache-2.0 | https://github.com/tauri-apps/plugins-workspace |
| `serde` | MIT hoặc Apache-2.0 | https://github.com/serde-rs/serde |
| `serde_json` | MIT hoặc Apache-2.0 | https://github.com/serde-rs/json |
| `image` | MIT hoặc Apache-2.0 | https://github.com/image-rs/image |
| `rayon` | MIT hoặc Apache-2.0 | https://github.com/rayon-rs/rayon |
| `webp` | MIT hoặc Apache-2.0 | https://github.com/jaredforth/webp |
| `libwebp` (thư viện C bên trong crate `webp`) | BSD-3-Clause | https://chromium.googlesource.com/webm/libwebp |

Các crate phụ thuộc gián tiếp trong `Cargo.lock` giữ giấy phép riêng (MIT / Apache-2.0 / BSD / Zlib…) — tra theo trường `repository` trong `cargo metadata`.

## Font chữ (SIL Open Font License 1.1)

| Font | Dùng cho | Giấy phép | Nguồn (git) |
|---|---|---|---|
| Be Vietnam Pro | giao diện, watermark, Sửa chữ PDF | SIL OFL 1.1 — `src/assets/fonts/OFL.txt` | https://github.com/bettergui/BeVietnamPro |
| Arimo (≈ Arial) | Sửa chữ PDF | SIL OFL 1.1 — `src/assets/fonts/OFL-Arimo.txt` | https://github.com/googlefonts/arimo |
| Tinos (≈ Times New Roman) | Sửa chữ PDF | SIL OFL 1.1 — `src/assets/fonts/OFL-Tinos.txt` | https://github.com/googlefonts/tinos |
| Cousine (≈ Courier New) | Sửa chữ PDF | SIL OFL 1.1 — `src/assets/fonts/OFL-Cousine.txt` | https://github.com/googlefonts/cousine |

## Dữ liệu PDF.js (`public/pdfjs/`)

`cmaps/`, `standard_fonts/`, `wasm/`, `iccs/` trích từ `pdfjs-dist` (Apache-2.0 — https://github.com/mozilla/pdf.js) kèm giấy phép của từng thành phần (xem các file `LICENSE*` tương ứng trong từng thư mục):

| Thành phần | Giấy phép | Nguồn (git) |
|---|---|---|
| `cmaps/` — Adobe CMap resources | BSD-3-Clause kiểu Adobe (`cmaps/LICENSE`) | https://github.com/adobe-type-tools/cmap-resources |
| `standard_fonts/` — Foxit / PDFium | BSD-3-Clause (`standard_fonts/LICENSE_FOXIT`) | https://github.com/PDFium/PDFium |
| `standard_fonts/` — Liberation | GPL-2.0 kèm ngoại lệ nhúng font (`standard_fonts/LICENSE_LIBERATION`) | https://github.com/liberationfonts/liberation-fonts |
| `wasm/` — JBIG2 (`pdf.js.jbig2`) | Apache-2.0 (`wasm/LICENSE_PDFJS_JBIG2`) | https://github.com/mozilla/pdf.js.jbig2 |
| `wasm/` — OpenJPEG | BSD-2-Clause (`wasm/LICENSE_OPENJPEG`) | https://github.com/uclouvain/openjpeg |
| `wasm/` — QuickJS | MIT (`wasm/LICENSE_QUICKJS`) | https://github.com/bellard/quickjs |
| `wasm/` — qcms (`pdf.js.qcms`) | MIT (`wasm/LICENSE_PDFJS_QCMS`) | https://github.com/mozilla/pdf.js.qcms · https://github.com/FirefoxGraphics/qcms |
| `iccs/` | CC0 1.0 (`iccs/LICENSE`) | https://github.com/mozilla/pdf.js |
