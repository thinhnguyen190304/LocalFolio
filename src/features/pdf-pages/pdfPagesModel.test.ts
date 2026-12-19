import { describe, expect, it } from "vitest";
import {
  createPageItems,
  movePageItem,
  pageDisplayRotation,
  removePageItem,
  rotatePageItem,
  usedSourceDocs,
  type SourceDoc,
} from "./pdfPagesModel";

const src = (id: string): SourceDoc => ({ id, path: `C:/${id}.pdf`, name: `${id}.pdf`, size: 1, mtimeMs: 1, pageCount: 2 });

describe("pdfPagesModel", () => {
  it("createPageItems: mỗi trang 1 khoá duy nhất, chuẩn hoá góc gốc và bắt đầu userRotation = 0", () => {
    const items = createPageItems("s1", "a.pdf", [0, 90, 450, -90]);
    expect(items.map((p) => p.key)).toEqual(["s1-p0", "s1-p1", "s1-p2", "s1-p3"]);
    expect(items.map((p) => p.pageIndex)).toEqual([0, 1, 2, 3]);
    expect(items.map((p) => p.baseRotation)).toEqual([0, 90, 90, 270]);
    expect(items.every((p) => p.userRotation === 0 && p.sourceName === "a.pdf")).toBe(true);
  });

  it("pageDisplayRotation: cộng góc gốc + góc người dùng xoay (mod 360)", () => {
    const [p] = createPageItems("s1", "a.pdf", [90]);
    expect(pageDisplayRotation(rotatePageItem([p], p.key, 90)[0])).toBe(180);
    expect(pageDisplayRotation(rotatePageItem([p], p.key, -90)[0])).toBe(0);
    expect(pageDisplayRotation(rotatePageItem([p], p.key, 270)[0])).toBe(0);
  });

  it("rotatePageItem chỉ đổi đúng trang được chọn", () => {
    const items = createPageItems("s1", "a.pdf", [0, 0]);
    const out = rotatePageItem(items, "s1-p1", 90);
    expect(out[0].userRotation).toBe(0);
    expect(out[1].userRotation).toBe(90);
    expect(items[1].userRotation).toBe(0); // không sửa mảng cũ
  });

  it("removePageItem bỏ đúng trang theo khoá", () => {
    const items = createPageItems("s1", "a.pdf", [0, 0, 0]);
    expect(removePageItem(items, "s1-p1").map((p) => p.key)).toEqual(["s1-p0", "s1-p2"]);
  });

  it("movePageItem kéo-thả đổi chỗ được xuyên file nguồn; khoá lạ thì giữ nguyên", () => {
    const items = [...createPageItems("s1", "a.pdf", [0, 0]), ...createPageItems("s2", "b.pdf", [0])];
    const out = movePageItem(items, "s1-p0", "s2-p0");
    expect(out.map((p) => p.key)).toEqual(["s1-p1", "s2-p0", "s1-p0"]);
    expect(movePageItem(items, "s1-p0", "s1-p0")).toBe(items);
    expect(movePageItem(items, "khong-co", "s2-p0")).toBe(items);
    expect(movePageItem(items, "s1-p0", "khong-co")).toBe(items);
  });

  it("usedSourceDocs chỉ trả các file nguồn còn trang trong danh sách, giữ thứ tự gốc", () => {
    const sources = [src("s1"), src("s2"), src("s3")];
    const pages = [...createPageItems("s3", "s3.pdf", [0]), ...createPageItems("s1", "s1.pdf", [0])];
    expect(usedSourceDocs(sources, pages).map((s) => s.id)).toEqual(["s1", "s3"]);
    expect(usedSourceDocs(sources, [])).toEqual([]);
  });
});
