import { A4_MM } from "./units";
import { measureTextMm, opticalCenterHeightMm } from "./fonts";

export type CardPresetId = "stacked" | "side" | "large";

/** Vị trí ảnh trên trang A4, đơn vị mm, gốc trên-trái. */
export type Placement = { x: number; y: number; w: number; h: number };

export type WatermarkSpec = {
  enabled: boolean;
  text: string;
  fontSizeMm: number;
  opacity: number;
  /** Góc xoay theo chiều kim đồng hồ khi nhìn trên màn hình (độ). */
  angleDeg: number;
};

/**
 * Vị trí watermark đã quy về **điểm neo baseline** (mm, gốc trên-trái) + góc theo chiều kim đồng hồ.
 * SVG vẽ: <text x y transform="rotate(angleDeg x y)"> (text-anchor=start, baseline mặc định).
 * PDF vẽ: drawText tại (mmToPt(x), mmTopToPdfY(y)) với rotate: degrees(-angleDeg).
 */
export type WatermarkLayout = {
  text: string;
  x: number;
  y: number;
  angleDeg: number;
  fontSizeMm: number;
  opacity: number;
};

/** Kích thước thật của thẻ CCCD / BHYT / bằng lái PET (mm). */
export const CARD_MM = { w: 85.6, h: 53.98 } as const;

export const CARD_PRESETS: { id: CardPresetId; label: string; hint: string }[] = [
  { id: "stacked", label: "Xếp dọc 1:1", hint: "2 thẻ đúng kích thước thật, trên–dưới" },
  { id: "side", label: "Xếp ngang 1:1", hint: "2 thẻ đúng kích thước thật, trái–phải" },
  { id: "large", label: "Phóng to 1.4×", hint: "Dễ đọc hơn khi photo" },
];

export function cardPlacements(preset: CardPresetId): [Placement, Placement] {
  const { w: PW, h: PH } = A4_MM;
  if (preset === "side") {
    const gap = 12;
    const totalW = CARD_MM.w * 2 + gap;
    const x0 = (PW - totalW) / 2;
    const y = (PH - CARD_MM.h) / 2;
    return [
      { x: x0, y, w: CARD_MM.w, h: CARD_MM.h },
      { x: x0 + CARD_MM.w + gap, y, w: CARD_MM.w, h: CARD_MM.h },
    ];
  }
  if (preset === "large") {
    const scale = 1.4;
    const w = CARD_MM.w * scale;
    const h = CARD_MM.h * scale;
    const gap = 14;
    const y0 = (PH - (h * 2 + gap)) / 2;
    const x = (PW - w) / 2;
    return [
      { x, y: y0, w, h },
      { x, y: y0 + h + gap, w, h },
    ];
  }
  const gap = 12;
  const y0 = (PH - (CARD_MM.h * 2 + gap)) / 2;
  const x = (PW - CARD_MM.w) / 2;
  return [
    { x, y: y0, w: CARD_MM.w, h: CARD_MM.h },
    { x, y: y0 + CARD_MM.h + gap, w: CARD_MM.w, h: CARD_MM.h },
  ];
}

/** Căn ảnh vào giữa khung theo kiểu "contain" (giữ đúng tỷ lệ, không cắt, không méo). */
export function fitImageInside(imgW: number, imgH: number, box: Placement): Placement {
  if (!Number.isFinite(imgW) || !Number.isFinite(imgH) || imgW <= 0 || imgH <= 0) {
    return { ...box };
  }
  const scale = Math.min(box.w / imgW, box.h / imgH);
  const w = imgW * scale;
  const h = imgH * scale;
  return { x: box.x + (box.w - w) / 2, y: box.y + (box.h - h) / 2, w, h };
}

export const WATERMARK_DEFAULT: WatermarkSpec = {
  /** Mặc định TẮT ở mọi nơi (Ghép A4, Chỉnh trang PDF, Sửa chữ PDF) — người dùng tự bật khi cần. */
  enabled: false,
  text: "Chỉ dùng để nộp hồ sơ – không sử dụng cho mục đích khác",
  fontSizeMm: 7,
  opacity: 0.14,
  angleDeg: 35,
};

export const WATERMARK_MAX_WIDTH_MM = 270;

/**
 * Tính vị trí baseline của watermark để tâm dòng chữ nằm đúng tại `center` (mặc định giữa trang A4).
 * Nếu chữ quá dài, tự thu nhỏ cỡ chữ để không tràn quá `maxWidthMm` (mặc định WATERMARK_MAX_WIDTH_MM).
 */
export function computeWatermarkLayout(
  spec: WatermarkSpec,
  center?: { x: number; y: number },
  page: { w: number; h: number } = A4_MM,
  maxWidthMm: number = WATERMARK_MAX_WIDTH_MM,
): WatermarkLayout {
  const text = spec.text.trim();
  const cx = center?.x ?? page.w / 2;
  const cy = center?.y ?? page.h / 2;
  const maxW = Math.max(10, maxWidthMm);

  let fontSizeMm = Math.min(40, Math.max(2, spec.fontSizeMm));
  let width = measureTextMm(text, fontSizeMm);
  if (width > maxW && width > 0) {
    fontSizeMm = (fontSizeMm * maxW) / width;
    width = measureTextMm(text, fontSizeMm);
  }

  const hc = opticalCenterHeightMm(fontSizeMm);
  const rad = (spec.angleDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);

  // Tâm = anchor + R(θ)·(W/2, -hc), với R xoay theo chiều kim đồng hồ trong hệ y-hướng-xuống.
  const x = cx - (cos * (width / 2) - sin * (-hc));
  const y = cy - (sin * (width / 2) + cos * (-hc));

  return {
    text,
    x,
    y,
    angleDeg: spec.angleDeg,
    fontSizeMm,
    opacity: Math.min(0.9, Math.max(0.02, spec.opacity)),
  };
}
