import { rgb, type RGB } from "pdf-lib";

/**
 * Đổi màu hex `#rrggbb` (hoặc `rrggbb`) sang RGB của pdf-lib (kênh 0..1).
 * Chuỗi không hợp lệ → màu đen.
 */
export function hexToPdfRgb(hex: string): RGB {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return rgb(0, 0, 0);
  const n = parseInt(m[1], 16);
  return rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
}
