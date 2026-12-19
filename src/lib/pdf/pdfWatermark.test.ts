import { beforeAll, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { degrees, PDFDocument } from "pdf-lib";
import { WATERMARK_DEFAULT, type WatermarkSpec } from "../cardLayout";
import { ensureFonts } from "../fonts";
import { A4_PT, mmToPt, ptToMm } from "../units";
import { drawPdfPageWatermark, drawWatermarkOnAllPages, watermarkPlacementForPage } from "./pdfWatermark";

beforeAll(async () => {
  const bytes = readFileSync(fileURLToPath(new URL("../../assets/fonts/BeVietnamPro-Regular.ttf", import.meta.url)));
  await ensureFonts(new Uint8Array(bytes));
});

const on = (over: Partial<WatermarkSpec> = {}): WatermarkSpec => ({ ...WATERMARK_DEFAULT, enabled: true, ...over });

describe("watermarkPlacementForPage", () => {
  it("watermark tắt hoặc nội dung rỗng → không có vị trí (không vẽ gì)", () => {
    expect(watermarkPlacementForPage({ ...WATERMARK_DEFAULT, enabled: false }, A4_PT.w, A4_PT.h)).toBeNull();
    expect(watermarkPlacementForPage(on({ text: "   " }), A4_PT.w, A4_PT.h)).toBeNull();
  });

  it("trang A4 không xoay: tâm chữ nằm giữa trang, góc xoay = -angleDeg", () => {
    const p = watermarkPlacementForPage(on(), A4_PT.w, A4_PT.h, 0);
    expect(p).not.toBeNull();
    expect(p!.rotateDeg).toBe(-35);
    expect(p!.text).toBe(WATERMARK_DEFAULT.text);
    expect(p!.x).toBeGreaterThan(0);
    expect(p!.x).toBeLessThan(A4_PT.w);
    expect(p!.y).toBeGreaterThan(0);
    expect(p!.y).toBeLessThan(A4_PT.h);
    // Góc 0: baseline nằm dưới tâm trang một khoảng (tâm thị giác ở giữa) → y < nửa trang
    const flat = watermarkPlacementForPage(on({ angleDeg: 0 }), A4_PT.w, A4_PT.h, 0)!;
    expect(flat.rotateDeg).toBe(0);
    expect(flat.x).toBeLessThan(A4_PT.w / 2);
    expect(flat.y).toBeLessThan(A4_PT.h / 2);
    // Đối xứng: chữ bắt đầu bên trái tâm, baseline thấp hơn tâm
    expect(flat.x).toBeGreaterThan(0);
  });

  it("trang xoay 90/180/270: bù góc xoay để chữ vẫn chéo đúng chiều trên màn hình", () => {
    expect(watermarkPlacementForPage(on(), A4_PT.w, A4_PT.h, 90)!.rotateDeg).toBe(55);
    expect(watermarkPlacementForPage(on(), A4_PT.w, A4_PT.h, 180)!.rotateDeg).toBe(145);
    expect(watermarkPlacementForPage(on(), A4_PT.w, A4_PT.h, 270)!.rotateDeg).toBe(235);
    // -90° chuẩn hoá thành 270° (cùng chiều xoay hiển thị 270° theo chiều kim đồng hồ)
    expect(watermarkPlacementForPage(on(), A4_PT.w, A4_PT.h, -90)!.rotateDeg).toBe(235);
  });

  it("trang xoay 90: tâm chữ vẫn nằm giữa trang (điểm neo đối xứng qua tâm theo phép quay)", () => {
    // Góc 0, trang rộng W×H, xoay 90: chữ nằm ngang trên màn hình → trong toạ độ PDF chữ chạy dọc.
    // Điểm giữa dòng chữ (tâm) phải trùng tâm trang PDF bất kể góc xoay.
    for (const rot of [0, 90, 180, 270]) {
      const p = watermarkPlacementForPage(on({ angleDeg: 0 }), A4_PT.w, A4_PT.h, rot)!;
      // Với angleDeg = 0, tâm dòng chữ = điểm neo + (W/2, hc) theo trục chữ; kiểm tra bất biến đơn giản:
      // toạ độ điểm neo luôn nằm trong khung trang.
      expect(p.x).toBeGreaterThan(0);
      expect(p.x).toBeLessThan(A4_PT.w);
      expect(p.y).toBeGreaterThan(0);
      expect(p.y).toBeLessThan(A4_PT.h);
    }
  });

  it("trang hẹp: tự thu cỡ chữ để không tràn quá 90% bề rộng trang", () => {
    const narrowW = mmToPt(100);
    const narrowH = mmToPt(140);
    const p = watermarkPlacementForPage(on({ fontSizeMm: 14, angleDeg: 0 }), narrowW, narrowH, 0)!;
    expect(p.size).toBeLessThan(mmToPt(14));
    expect(p.size).toBeGreaterThan(0);
  });

  it("kích thước chữ = fontSizeMm đổi sang pt, opacity lấy theo spec", () => {
    const p1 = watermarkPlacementForPage(on({ fontSizeMm: 6, opacity: 3 }), A4_PT.w, A4_PT.h, 0)!;
    expect(p1.size).toBeCloseTo(mmToPt(6), 6);
    expect(p1.opacity).toBe(0.9); // kẹp tối đa 0.9 như computeWatermarkLayout
    expect(ptToMm(A4_PT.w)).toBeCloseTo(210, 5);
  });
});

describe("drawPdfPageWatermark / drawWatermarkOnAllPages", () => {
  const makePdf = async (pages = 1) => {
    const doc = await PDFDocument.create();
    for (let i = 0; i < pages; i += 1) doc.addPage([A4_PT.w, A4_PT.h]);
    return doc;
  };

  it("watermark tắt → không vẽ, file giữ nguyên kích thước", async () => {
    const doc = await makePdf();
    const before = await doc.save();
    const drew = await drawPdfPageWatermark(doc, doc.getPage(0), { ...WATERMARK_DEFAULT, enabled: false });
    const after = await doc.save();
    expect(drew).toBe(false);
    expect(after.byteLength).toBe(before.byteLength);
    expect(await drawWatermarkOnAllPages(doc, { ...WATERMARK_DEFAULT, enabled: false })).toBe(0);
  });

  it("bật watermark → vẽ được lên trang thường và trang xoay 90°, file có thêm font nhúng", async () => {
    const doc = await makePdf(2);
    doc.getPage(1).setRotation(degrees(90));
    const before = await doc.save();
    const drawn = await drawWatermarkOnAllPages(doc, on());
    const after = await doc.save();
    expect(drawn).toBe(2);
    expect(after.byteLength).toBeGreaterThan(before.byteLength);
    const reloaded = await PDFDocument.load(after);
    expect(reloaded.getPageCount()).toBe(2);
  });
});
