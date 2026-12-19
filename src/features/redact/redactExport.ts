import type { PDFDocumentProxy } from "pdfjs-dist";
import { PDFDocument } from "pdf-lib";
import { applyScrubbedPdfMetadata } from "../../lib/pdf/pdfMeta";
import { canvasToJpegBytes } from "../../lib/pdfjs";
import { normalizeAngle } from "../../lib/utils";

/** Khung che trên 1 trang, toạ độ chuẩn hoá 0..1 (gốc trên-trái). */
export type Rect = { id: string; x: number; y: number; w: number; h: number };
export type RectsByPage = Record<number, Rect[]>;
export type Dpi = 150 | 200 | 250;

export const REDACT_WARN_PAGES = 25;
export const REDACT_WARN_BYTES = 50 * 1024 * 1024;
export const REDACT_JPEG_QUALITY = 0.85;

export const REDACT_DPI_OPTIONS: { value: Dpi; label: string; hint: string }[] = [
  { value: 150, label: "150 DPI", hint: "Nhẹ, nhanh" },
  { value: 200, label: "200 DPI", hint: "Khuyên dùng" },
  { value: 250, label: "250 DPI", hint: "Nét, file to" },
];

/** Vùng che (toạ độ chuẩn hoá 0..1) → hình chữ nhật pixel trên canvas (làm tròn ra ngoài để phủ kín). */
export function redactionRectPx(
  r: Pick<Rect, "x" | "y" | "w" | "h">,
  width: number,
  height: number,
): { x: number; y: number; w: number; h: number } {
  return {
    x: Math.floor(r.x * width),
    y: Math.floor(r.y * height),
    w: Math.ceil(r.w * width),
    h: Math.ceil(r.h * height),
  };
}

/** Tô đen các khung che lên canvas trang đã render (tại chỗ). */
export function paintRedactions(
  ctx: Pick<CanvasRenderingContext2D, "fillStyle" | "fillRect">,
  rects: Rect[],
  width: number,
  height: number,
): void {
  ctx.fillStyle = "#000000";
  for (const r of rects) {
    const p = redactionRectPx(r, width, height);
    ctx.fillRect(p.x, p.y, p.w, p.h);
  }
}

/**
 * Dựng PDF "mới tinh" cho tính năng Che thông tin: mỗi trang render ở `dpi`, tô đen các khung che,
 * nén JPEG rồi nhúng làm ảnh toàn trang (chữ bên dưới khung che bị xóa hẳn).
 * Trả về `null` nếu người dùng hủy giữa chừng (không ghi file nào).
 */
export async function buildRedactedPdf(opts: {
  doc: PDFDocumentProxy;
  pageCount: number;
  rects: RectsByPage;
  dpi: Dpi;
  isCancelled: () => boolean;
  onProgress: (done: number, total: number) => void;
}): Promise<Uint8Array | null> {
  const { doc, pageCount, rects, dpi, isCancelled, onProgress } = opts;
  const out = await PDFDocument.create();

  for (let i = 0; i < pageCount; i += 1) {
    if (isCancelled()) break;
    const page = await doc.getPage(i + 1);
    const rotation = normalizeAngle(page.rotate);
    const baseViewport = page.getViewport({ scale: 1, rotation });
    const viewport = page.getViewport({ scale: dpi / 72, rotation });
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.ceil(viewport.width));
    canvas.height = Math.max(1, Math.ceil(viewport.height));
    await page.render({ canvas, viewport, background: "#ffffff" }).promise;
    if (isCancelled()) {
      page.cleanup();
      break;
    }
    const ctx = canvas.getContext("2d");
    if (ctx) paintRedactions(ctx, rects[i] ?? [], canvas.width, canvas.height);
    const jpegBytes = await canvasToJpegBytes(canvas, REDACT_JPEG_QUALITY);
    canvas.width = 0;
    canvas.height = 0;
    page.cleanup();
    if (isCancelled()) break;

    const embedded = await out.embedJpg(jpegBytes);
    const outPage = out.addPage([baseViewport.width, baseViewport.height]);
    outPage.drawImage(embedded, {
      x: 0,
      y: 0,
      width: baseViewport.width,
      height: baseViewport.height,
    });
    onProgress(i + 1, pageCount);
  }

  if (isCancelled()) return null;
  // PDF mới tinh: không mang metadata, annotation, form, attachment hay bookmark từ file gốc.
  applyScrubbedPdfMetadata(out);
  return out.save({ useObjectStreams: true });
}
