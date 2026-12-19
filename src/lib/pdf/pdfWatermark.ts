import fontkit from "@pdf-lib/fontkit";
import { degrees, rgb, type PDFDocument, type PDFFont, type PDFPage } from "pdf-lib";
import { computeWatermarkLayout, type WatermarkSpec } from "../cardLayout";
import { ensureFonts, getFontBytes } from "../fonts";
import { mmToPt, ptToMm } from "../units";
import { normalizeAngle } from "../utils";

/** Vị trí đã quy về toạ độ vẽ của pdf-lib (gốc dưới-trái, pt) cho 1 trang PDF. */
export type PdfWatermarkPlacement = {
  text: string;
  x: number;
  y: number;
  size: number;
  /** Góc xoay truyền cho `page.drawText` (độ, ngược chiều kim đồng hồ trong hệ PDF). */
  rotateDeg: number;
  opacity: number;
};

/**
 * Tính chỗ đặt watermark (chữ mờ chéo, căn giữa trang) cho 1 trang PDF kích thước `pageWidthPt × pageHeightPt`,
 * có tính góc xoay hiển thị `rotationDeg` (0/90/180/270) để trên màn hình chữ luôn nằm chéo đúng chiều
 * và tâm chữ trùng tâm trang nhìn thấy. Trả về `null` nếu watermark đang tắt hoặc nội dung rỗng.
 */
export function watermarkPlacementForPage(
  spec: WatermarkSpec,
  pageWidthPt: number,
  pageHeightPt: number,
  rotationDeg = 0,
): PdfWatermarkPlacement | null {
  if (!spec.enabled || !spec.text.trim()) return null;
  const rot = normalizeAngle(rotationDeg);
  const wMm = ptToMm(pageWidthPt);
  const hMm = ptToMm(pageHeightPt);
  const swapped = rot === 90 || rot === 270;
  const view = { w: swapped ? hMm : wMm, h: swapped ? wMm : hMm };
  // Bề rộng tối đa 90% trang để chữ không chạm mép bất kể khổ giấy.
  const layout = computeWatermarkLayout(spec, { x: view.w / 2, y: view.h / 2 }, view, view.w * 0.9);

  // Đổi điểm neo (mm, gốc trên-trái của trang nhìn thấy) sang toạ độ PDF (gốc dưới-trái) theo góc xoay trang.
  let xMm: number;
  let yMm: number;
  if (rot === 90) {
    xMm = layout.y;
    yMm = layout.x;
  } else if (rot === 180) {
    xMm = wMm - layout.x;
    yMm = hMm - layout.y;
  } else if (rot === 270) {
    xMm = wMm - layout.y;
    yMm = hMm - layout.x;
  } else {
    xMm = layout.x;
    yMm = hMm - layout.y;
  }

  return {
    text: layout.text,
    x: mmToPt(xMm),
    y: mmToPt(yMm),
    size: mmToPt(layout.fontSizeMm),
    rotateDeg: rot - layout.angleDeg,
    opacity: layout.opacity,
  };
}

/** Nhúng font watermark 1 lần (Be Vietnam Pro subset) để vẽ dùng chung cho nhiều trang. */
export async function embedWatermarkFont(doc: PDFDocument): Promise<PDFFont> {
  await ensureFonts();
  // Tự đăng ký fontkit để tài liệu nào (tạo mới hay load) cũng nhúng được font mà không cần chuẩn bị trước.
  doc.registerFontkit(fontkit);
  return doc.embedFont(getFontBytes(), { subset: true });
}

/**
 * Vẽ watermark lên 1 trang PDF bất kỳ (chữ mờ chéo tiếng Việt, căn giữa trang) bằng font Be Vietnam Pro (OFL).
 * Truyền `font` (từ `embedWatermarkFont`) để chỉ nhúng font 1 lần cho cả tài liệu.
 * Trả về `false` nếu watermark đang tắt / nội dung rỗng (không vẽ gì).
 */
export async function drawPdfPageWatermark(
  doc: PDFDocument,
  page: PDFPage,
  spec: WatermarkSpec,
  font?: PDFFont,
): Promise<boolean> {
  const { width, height } = page.getSize();
  const placement = watermarkPlacementForPage(spec, width, height, page.getRotation().angle);
  if (!placement) return false;
  let wmFont = font;
  if (!wmFont) {
    wmFont = await embedWatermarkFont(doc);
  }
  page.drawText(placement.text, {
    x: placement.x,
    y: placement.y,
    size: placement.size,
    font: wmFont,
    rotate: degrees(placement.rotateDeg),
    opacity: placement.opacity,
    color: rgb(0.06, 0.06, 0.1),
  });
  return true;
}

/** Vẽ watermark lên toàn bộ các trang của tài liệu (nếu đang bật). Trả về số trang đã vẽ. */
export async function drawWatermarkOnAllPages(doc: PDFDocument, spec: WatermarkSpec): Promise<number> {
  if (!spec.enabled || !spec.text.trim()) return 0;
  const font = await embedWatermarkFont(doc);
  let drawn = 0;
  for (let i = 0; i < doc.getPageCount(); i += 1) {
    if (await drawPdfPageWatermark(doc, doc.getPage(i), spec, font)) drawn += 1;
  }
  return drawn;
}
