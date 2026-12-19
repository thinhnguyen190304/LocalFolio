export const MM_PER_INCH = 25.4;
export const PT_PER_INCH = 72;

/** Khổ A4 theo mm (gốc toạ độ trên-trái, trục y hướng xuống — giống SVG/CSS). */
export const A4_MM = { w: 210, h: 297 } as const;

export function mmToPt(mm: number): number {
  return (mm * PT_PER_INCH) / MM_PER_INCH;
}

export function ptToMm(pt: number): number {
  return (pt * MM_PER_INCH) / PT_PER_INCH;
}

/** Khổ A4 theo point (đơn vị pdf-lib). */
export const A4_PT = { w: mmToPt(A4_MM.w), h: mmToPt(A4_MM.h) } as const;

/**
 * Đổi toạ độ y tính từ mép trên (mm) sang toạ độ PDF (gốc dưới-trái, y hướng lên, point).
 */
export function mmTopToPdfY(yMm: number, pageHeightMm: number = A4_MM.h): number {
  return mmToPt(pageHeightMm - yMm);
}
