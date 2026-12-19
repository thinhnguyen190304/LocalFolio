import { PDFDocument, degrees, rgb } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import { A4_PT, mmToPt, mmTopToPdfY } from "./units";
import {
  cardPlacements,
  computeWatermarkLayout,
  fitImageInside,
  type CardPresetId,
  type WatermarkSpec,
} from "./cardLayout";
import { ensureFonts, getFontBytes } from "./fonts";
import { applyPdfMetadata } from "./pdf/pdfMeta";

export type NormalizedImageData = { bytes: Uint8Array; width: number; height: number };

export type BuildCardPdfOptions = {
  front: NormalizedImageData;
  back: NormalizedImageData;
  preset: CardPresetId;
  watermark: WatermarkSpec;
};

/**
 * Dựng PDF A4: 2 ảnh giấy tờ (JPEG đã chuẩn hóa) đặt theo preset + watermark tiếng Việt.
 * Toạ độ lấy từ đúng module `cardLayout` mà preview SVG dùng → khớp tuyệt đối.
 */
export async function buildCardPdf(opts: BuildCardPdfOptions): Promise<Uint8Array> {
  await ensureFonts();
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const page = doc.addPage([A4_PT.w, A4_PT.h]);

  const placements = cardPlacements(opts.preset);
  const images = [opts.front, opts.back];
  for (let i = 0; i < 2; i += 1) {
    const box = placements[i];
    const image = images[i];
    const fit = fitImageInside(image.width, image.height, box);
    const img = await doc.embedJpg(image.bytes);
    page.drawImage(img, {
      x: mmToPt(fit.x),
      y: mmTopToPdfY(fit.y + fit.h),
      width: mmToPt(fit.w),
      height: mmToPt(fit.h),
    });
  }

  if (opts.watermark.enabled && opts.watermark.text.trim()) {
    const wm = computeWatermarkLayout(opts.watermark);
    const font = await doc.embedFont(getFontBytes(), { subset: true });
    page.drawText(wm.text, {
      x: mmToPt(wm.x),
      y: mmTopToPdfY(wm.y),
      size: mmToPt(wm.fontSizeMm),
      font,
      rotate: degrees(-wm.angleDeg),
      opacity: wm.opacity,
      color: rgb(0.06, 0.06, 0.1),
    });
  }

  applyPdfMetadata(doc, "Giấy tờ ghép A4");

  return doc.save({ useObjectStreams: true });
}
