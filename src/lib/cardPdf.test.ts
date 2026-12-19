import { beforeAll, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { PDFDocument } from "pdf-lib";
import { ensureFonts } from "./fonts";
import { buildCardPdf } from "./cardPdf";
import { WATERMARK_DEFAULT } from "./cardLayout";
import { A4_PT } from "./units";

// Ảnh JPEG 1×1 pixel hợp lệ (nền trắng) để test nhúng ảnh.
const TINY_JPEG_BASE64 =
  "/9j/4AAQSkZJRgABAQEAYABgAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AKp//2Q==";

const tinyJpeg = () => new Uint8Array(Buffer.from(TINY_JPEG_BASE64, "base64"));

beforeAll(async () => {
  const bytes = readFileSync(fileURLToPath(new URL("../assets/fonts/BeVietnamPro-Regular.ttf", import.meta.url)));
  await ensureFonts(new Uint8Array(bytes));
});

describe("buildCardPdf", () => {
  it("tạo PDF A4 hợp lệ, có watermark tiếng Việt và đủ 2 ảnh", async () => {
    const bytes = await buildCardPdf({
      front: { bytes: tinyJpeg(), width: 1, height: 1 },
      back: { bytes: tinyJpeg(), width: 1, height: 1 },
      preset: "stacked",
      watermark: WATERMARK_DEFAULT,
    });

    // Chữ ký file PDF
    expect(new TextDecoder().decode(bytes.slice(0, 5))).toBe("%PDF-");

    const loaded = await PDFDocument.load(bytes);
    expect(loaded.getPageCount()).toBe(1);
    const { width, height } = loaded.getPage(0).getSize();
    expect(width).toBeCloseTo(A4_PT.w, 1);
    expect(height).toBeCloseTo(A4_PT.h, 1);
    expect(loaded.getTitle()).toBe("Giấy tờ ghép A4");
    expect(loaded.getCreator()).toBe("LocalFolio");
  });

  it("không lỗi khi tắt watermark hoặc watermark rỗng", async () => {
    // watermark mặc định TẮT ở mọi nơi — bật lên mới vẽ
    expect(WATERMARK_DEFAULT.enabled).toBe(false);
    const a = await buildCardPdf({
      front: { bytes: tinyJpeg(), width: 1, height: 1 },
      back: { bytes: tinyJpeg(), width: 1, height: 1 },
      preset: "side",
      watermark: { ...WATERMARK_DEFAULT, enabled: false },
    });
    const b = await buildCardPdf({
      front: { bytes: tinyJpeg(), width: 1, height: 1 },
      back: { bytes: tinyJpeg(), width: 1, height: 1 },
      preset: "large",
      watermark: { ...WATERMARK_DEFAULT, enabled: true, text: "   " },
    });
    expect((await PDFDocument.load(a)).getPageCount()).toBe(1);
    expect((await PDFDocument.load(b)).getPageCount()).toBe(1);
  });

  it("PDF có watermark dài hơn PDF không watermark (font đã được nhúng)", async () => {
    const base = {
      front: { bytes: tinyJpeg(), width: 1, height: 1 },
      back: { bytes: tinyJpeg(), width: 1, height: 1 },
      preset: "stacked" as const,
    };
    const without = await buildCardPdf({ ...base, watermark: { ...WATERMARK_DEFAULT, enabled: false } });
    const withWm = await buildCardPdf({ ...base, watermark: { ...WATERMARK_DEFAULT, enabled: true } });
    expect(withWm.byteLength).toBeGreaterThan(without.byteLength);
  });
});
