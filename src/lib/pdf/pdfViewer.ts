import type { PDFDocumentProxy, PDFPageProxy } from "pdfjs-dist";
import { normalizeAngle } from "../utils";

/** Cạnh tối đa (px) của ảnh trang render — chặn trang khổng lồ / zoom lớn làm treo canvas. */
export const VIEWER_MAX_DIM = 4200;
/** Trừ hao bề rộng cho padding của khung xem (p-4 = 16px mỗi bên + thanh cuộn). */
export const VIEWER_PADDING_X = 36;
const VIEWER_MIN_WIDTH = 320;
const VIEWER_FALLBACK_WIDTH = 760;

export type ViewerPageInfo = {
  page: PDFPageProxy;
  /** Góc xoay thực của trang (đã chuẩn hoá về [0, 360)). */
  rotation: number;
  /** Tỷ lệ px / pt dùng để render. */
  scale: number;
  /** Kích thước canvas (px). */
  width: number;
  height: number;
  /** Kích thước trang tại scale 1 (pt), đã tính góc xoay. */
  baseWidth: number;
  baseHeight: number;
};

/**
 * Render 1 trang PDF lên canvas cho khung xem: vừa bề rộng khung × `zoom`, chặn cạnh dài tối đa `maxDim` px.
 * Hủy được qua `signal` (gọi `RenderTask.cancel()`); trả về `null` nếu đã bị hủy trước khi vẽ xong.
 */
export async function renderPdfPageToViewer(opts: {
  doc: PDFDocumentProxy;
  pageIndex: number;
  canvas: HTMLCanvasElement;
  containerW: number;
  zoom: number;
  maxDim?: number;
  signal?: AbortSignal;
}): Promise<ViewerPageInfo | null> {
  const { doc, pageIndex, canvas, containerW, zoom, signal } = opts;
  if (signal?.aborted) return null;

  const page = await doc.getPage(pageIndex + 1);
  if (signal?.aborted) return null;

  const rotation = normalizeAngle(page.rotate);
  const base = page.getViewport({ scale: 1, rotation });
  const avail = Math.max(VIEWER_MIN_WIDTH, (containerW || VIEWER_FALLBACK_WIDTH) - VIEWER_PADDING_X);
  let scale = (avail / base.width) * zoom;
  const maxDim = opts.maxDim ?? VIEWER_MAX_DIM;
  const longest = Math.max(base.width * scale, base.height * scale);
  if (longest > maxDim) scale *= maxDim / longest;

  const viewport = page.getViewport({ scale, rotation });
  canvas.width = Math.max(1, Math.floor(viewport.width));
  canvas.height = Math.max(1, Math.floor(viewport.height));

  const task = page.render({ canvas, viewport, background: "#ffffff" });
  const onAbort = () => {
    try {
      task.cancel();
    } catch {
      // bỏ qua
    }
  };
  signal?.addEventListener("abort", onAbort, { once: true });
  try {
    await task.promise;
  } catch (e) {
    if (signal?.aborted) return null;
    throw e;
  } finally {
    signal?.removeEventListener("abort", onAbort);
  }
  if (signal?.aborted) return null;

  return {
    page,
    rotation,
    scale,
    width: canvas.width,
    height: canvas.height,
    baseWidth: base.width,
    baseHeight: base.height,
  };
}
