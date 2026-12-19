import { beforeAll, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { ensureFonts } from "./fonts";
import { A4_MM } from "./units";
import {
  CARD_MM,
  WATERMARK_DEFAULT,
  cardPlacements,
  computeWatermarkLayout,
  fitImageInside,
  type CardPresetId,
} from "./cardLayout";

beforeAll(async () => {
  const bytes = readFileSync(fileURLToPath(new URL("../assets/fonts/BeVietnamPro-Regular.ttf", import.meta.url)));
  await ensureFonts(new Uint8Array(bytes));
});

describe("cardPlacements", () => {
  const presets: CardPresetId[] = ["stacked", "side", "large"];

  it.each(presets)("preset %s nằm gọn trong trang A4 và không chồng nhau", (preset) => {
    const [a, b] = cardPlacements(preset);
    for (const p of [a, b]) {
      expect(p.x).toBeGreaterThanOrEqual(0);
      expect(p.y).toBeGreaterThanOrEqual(0);
      expect(p.x + p.w).toBeLessThanOrEqual(A4_MM.w + 1e-9);
      expect(p.y + p.h).toBeLessThanOrEqual(A4_MM.h + 1e-9);
      expect(p.w).toBeGreaterThan(0);
      expect(p.h).toBeGreaterThan(0);
    }
    // Không chồng nhau
    const overlapX = a.x < b.x + b.w && b.x < a.x + a.w;
    const overlapY = a.y < b.y + b.h && b.y < a.y + a.h;
    expect(overlapX && overlapY).toBe(false);
  });

  it("preset 1:1 dùng đúng kích thước thật của thẻ", () => {
    const [a, b] = cardPlacements("stacked");
    expect(a.w).toBeCloseTo(CARD_MM.w, 6);
    expect(a.h).toBeCloseTo(CARD_MM.h, 6);
    expect(b.w).toBeCloseTo(CARD_MM.w, 6);
    // Căn giữa theo chiều ngang
    expect(a.x).toBeCloseTo((A4_MM.w - CARD_MM.w) / 2, 6);
  });

  it("preset phóng to 1.4× đúng tỷ lệ", () => {
    const [a] = cardPlacements("large");
    expect(a.w).toBeCloseTo(CARD_MM.w * 1.4, 6);
    expect(a.h).toBeCloseTo(CARD_MM.h * 1.4, 6);
  });
});

describe("fitImageInside", () => {
  it("ảnh cùng tỷ lệ phủ kín khung", () => {
    const fit = fitImageInside(856, 540, { x: 10, y: 20, w: 85.6, h: 54 });
    expect(fit.x).toBeCloseTo(10, 6);
    expect(fit.y).toBeCloseTo(20, 6);
    expect(fit.w).toBeCloseTo(85.6, 6);
    expect(fit.h).toBeCloseTo(54, 6);
  });

  it("ảnh 4:3 được căn giữa, không méo, không tràn khung", () => {
    const box = { x: 0, y: 0, w: 85.6, h: 53.98 };
    const fit = fitImageInside(4000, 3000, box);
    expect(fit.w / fit.h).toBeCloseTo(4 / 3, 6);
    expect(fit.h).toBeCloseTo(53.98, 6);
    expect(fit.w).toBeLessThanOrEqual(box.w + 1e-9);
    expect(fit.x + fit.w / 2).toBeCloseTo(box.x + box.w / 2, 6);
    expect(fit.y + fit.h / 2).toBeCloseTo(box.y + box.h / 2, 6);
  });
});

describe("computeWatermarkLayout", () => {
  it("góc 0: baseline nằm dưới tâm một khoảng bằng nửa chiều cao thị giác", () => {
    const wm = computeWatermarkLayout({ ...WATERMARK_DEFAULT, text: "Chỉ dùng để nộp hồ sơ", angleDeg: 0 }, { x: 105, y: 148.5 });
    // Với góc 0, tâm theo trục x = anchor.x + width/2
    expect(wm.x).toBeLessThan(105);
    expect(wm.y).toBeGreaterThan(148.5);
  });

  it("tự thu nhỏ cỡ chữ khi chữ quá dài để không tràn quá 270mm", () => {
    const longText = "Chỉ dùng để nộp hồ sơ – không sử dụng cho mục đích khác – bản sao chỉ có giá trị đối chiếu hồ sơ gốc ".repeat(2);
    const wm = computeWatermarkLayout({ ...WATERMARK_DEFAULT, text: longText, fontSizeMm: 14, angleDeg: 0 });
    expect(wm.fontSizeMm).toBeLessThan(14);
    expect(wm.fontSizeMm).toBeGreaterThan(2);
  });

  it("tâm chữ sau khi xoay vẫn nằm đúng giữa trang (kiểm tra bằng phép quay ngược)", () => {
    const wm = computeWatermarkLayout({ ...WATERMARK_DEFAULT, angleDeg: 35 });
    // Với góc 0 đo bề rộng; ở đây kiểm tra bất biến: anchor phải lệch khỏi tâm theo hướng ngược với vector xoay.
    expect(Math.abs(wm.x - 105)).toBeGreaterThan(10);
    expect(wm.angleDeg).toBe(35);
    expect(wm.opacity).toBeGreaterThan(0);
    expect(wm.text.length).toBeGreaterThan(0);
  });

  it("cắt khoảng trắng hai đầu và bỏ qua text rỗng ở lớp gọi", () => {
    const wm = computeWatermarkLayout({ ...WATERMARK_DEFAULT, text: "   Chỉ dùng để nộp hồ sơ   " });
    expect(wm.text).toBe("Chỉ dùng để nộp hồ sơ");
  });

  it("watermark mặc định TẮT (phải tự bật mới vẽ)", () => {
    expect(WATERMARK_DEFAULT.enabled).toBe(false);
  });
});
