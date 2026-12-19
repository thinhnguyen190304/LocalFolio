import type { ImageEntry, ImageFormat } from "../../lib/ipc";

export const IMAGE_EXT = ["jpg", "jpeg", "png", "webp", "bmp", "gif", "tif", "tiff"];
export const IMAGE_SUFFIX = "_da-xu-ly";

export const MAX_EDGE_OPTIONS: { value: number; label: string }[] = [
  { value: 0, label: "Giữ nguyên" },
  { value: 2560, label: "2560 px" },
  { value: 1920, label: "1920 px" },
  { value: 1280, label: "1280 px" },
  { value: 800, label: "800 px" },
];
export const MAX_EDGE_MIN = 16;
export const MAX_EDGE_MAX = 30000;

export const IMAGE_FORMATS: { value: ImageFormat; label: string; hint: string }[] = [
  { value: "jpg", label: "JPG", hint: "Ảnh chụp, tài liệu" },
  { value: "png", label: "PNG", hint: "Không mất dữ liệu" },
  { value: "webp", label: "WebP", hint: "Nhẹ nhất" },
];

export type ResolvedMaxEdge = { effectiveMaxEdge: number; customOutOfRange: boolean };

/**
 * Giá trị cạnh dài tối đa thực sự dùng khi chạy:
 * - ô tự nhập rỗng → dùng preset `presetEdge`;
 * - tự nhập "0" → 0 (giữ nguyên kích thước gốc);
 * - tự nhập số dương → kẹp trong [16, 30000] px; báo `customOutOfRange` nếu nhập vượt khoảng.
 */
export function resolveMaxEdge(customEdge: string, presetEdge: number): ResolvedMaxEdge {
  if (customEdge === "") return { effectiveMaxEdge: presetEdge, customOutOfRange: false };
  const parsed = Number(customEdge);
  if (!Number.isFinite(parsed) || parsed <= 0) return { effectiveMaxEdge: 0, customOutOfRange: false };
  const effectiveMaxEdge = Math.min(MAX_EDGE_MAX, Math.max(MAX_EDGE_MIN, parsed));
  return {
    effectiveMaxEdge,
    customOutOfRange: parsed < MAX_EDGE_MIN || parsed > MAX_EDGE_MAX,
  };
}

/** Số ảnh sẽ bị thu nhỏ nếu đặt cạnh dài tối đa `maxEdge` (0 = giữ nguyên → 0 ảnh). */
export function countWillResize(
  entries: Pick<ImageEntry, "supported" | "width" | "height">[],
  maxEdge: number,
): number {
  if (maxEdge <= 0) return 0;
  return entries.filter((e) => e.supported && e.width > 0 && Math.max(e.width, e.height) > maxEdge).length;
}
