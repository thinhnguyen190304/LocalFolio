import { baseName, extOf } from "./names";
import { readFile } from "./ipc";
import { toErrorInfo } from "./errors";

export const MAX_IMAGE_EDGE = 2000;
const JPEG_QUALITY = 0.9;
const UNSUPPORTED_HINT_EXT = ["heic", "heif"];

export type NormalizedImage = {
  name: string;
  path: string;
  /** Blob JPEG đã chuẩn hóa (đúng chiều EXIF, tối đa 2000px cạnh dài, nền trắng). */
  blob: Blob;
  /** Bytes JPEG dùng để nhúng thẳng vào pdf-lib. */
  bytes: Uint8Array;
  width: number;
  height: number;
  previewUrl: string;
  originalSize: number;
};

/**
 * Chuẩn hóa ảnh ngay khi thả file (chỉ dùng cho Tính năng 1 — 2 ảnh giấy tờ):
 * đọc file → createImageBitmap (tôn trọng EXIF orientation) → vẽ lên OffscreenCanvas
 * (thu nhỏ cạnh dài còn tối đa 2000px, flatten alpha lên nền trắng) → JPEG blob.
 * Preview và PDF dùng đúng blob này nên không bao giờ lệch hướng/ chất lượng.
 */
export async function normalizeImageFile(path: string): Promise<NormalizedImage> {
  const ext = extOf(path);
  if (UNSUPPORTED_HINT_EXT.includes(ext)) {
    throw {
      code: "HEIC",
      message: "Ảnh HEIC/HEIF (iPhone) chưa được hỗ trợ. Hãy chuyển sang JPG hoặc PNG trước.",
    };
  }

  const raw = await readFile(path);
  const sourceBlob = new Blob([raw as BlobPart]);

  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(sourceBlob, { imageOrientation: "from-image" });
  } catch (e) {
    const info = toErrorInfo(e);
    throw {
      code: "IMAGE_DECODE",
      message: `Không đọc được ảnh "${baseName(path)}". Hãy dùng JPG, PNG hoặc WebP.`,
      detail: info.detail ?? info.message,
    };
  }

  try {
    const longest = Math.max(bitmap.width, bitmap.height);
    const scale = longest > MAX_IMAGE_EDGE ? MAX_IMAGE_EDGE / longest : 1;
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));

    const canvas = new OffscreenCanvas(width, height);
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Không tạo được canvas 2D");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, width, height);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(bitmap, 0, 0, width, height);

    const blob = await canvas.convertToBlob({ type: "image/jpeg", quality: JPEG_QUALITY });
    const bytes = new Uint8Array(await blob.arrayBuffer());

    return {
      name: baseName(path),
      path,
      blob,
      bytes,
      width,
      height,
      previewUrl: URL.createObjectURL(blob),
      originalSize: raw.byteLength,
    };
  } finally {
    bitmap.close();
  }
}
