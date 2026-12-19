import { describe, expect, it } from "vitest";
import { hasAnyText, makeRun, type StyledLine } from "../../lib/richText";
import type { TextChunk } from "../../lib/textChunks";
import {
  ADD_TEXT_DEFAULT,
  DEFAULT_COVER_COLOR,
  DEFAULT_TEXT_COLOR,
  applyTextToEdit,
  coverFromChunk,
  createAddEdit,
  createChunkEdit,
  estimateLinesWidth,
  scaleFontSizes,
  type NewTextInput,
} from "./textEdit";

const chunk: TextChunk = {
  key: "p0-3-56.0-660.0",
  pageIndex: 0,
  str: "Số CCCD: 001099012345",
  x: 56,
  baselineY: 660,
  width: 138.6,
  fontSize: 11,
  font: { family: "bevietnam", bold: false, italic: false },
};

const textInput = (over: Partial<NewTextInput> = {}): NewTextInput => ({
  size: 11,
  color: DEFAULT_TEXT_COLOR,
  font: "bevietnam",
  lines: [{ runs: [makeRun("Số CCCD: 001099999999")] }],
  textW: 120,
  ...over,
});

describe("coverFromChunk", () => {
  it("phủ đoạn chữ kèm đệm 1.2pt mỗi phía, có chừa ascent/descent cho dấu tiếng Việt", () => {
    const c = coverFromChunk(chunk, "#ffffff");
    expect(c.color).toBe("#ffffff");
    expect(c.x).toBeCloseTo(54.8, 5);
    expect(c.w).toBeCloseTo(138.6 + 2.4, 5);
    expect(c.y).toBeCloseTo(660 - 11 * 0.28 - 1.2, 5);
    expect(c.h).toBeCloseTo(11 * 0.9 + 11 * 0.28 + 2.4, 5);
  });
});

describe("createChunkEdit (Factory)", () => {
  it("có chữ mới → kind 'replace' với toạ độ đúng baseline cũ", () => {
    const e = createChunkEdit({ id: "e1", pageIndex: 0, chunk, coverColor: DEFAULT_COVER_COLOR, text: textInput() });
    expect(e.kind).toBe("replace");
    expect(e.itemKey).toBe(chunk.key);
    expect(e.originalText).toBe(chunk.str);
    expect(e.originalWidth).toBe(chunk.width);
    expect(e.anchorX).toBe(56);
    expect(e.anchorY).toBe(660);
    expect(e.cover?.color).toBe(DEFAULT_COVER_COLOR);
    expect(e.text).toMatchObject({ x: 56, y: 660, size: 11, color: DEFAULT_TEXT_COLOR, font: "bevietnam" });
    expect(e.textW).toBe(120);
  });

  it("không có chữ mới → kind 'delete' (chỉ che chữ cũ), không có text", () => {
    const e = createChunkEdit({ id: "e2", pageIndex: 2, chunk, coverColor: "#fef3c7" });
    expect(e.kind).toBe("delete");
    expect(e.text).toBeUndefined();
    expect(e.textW).toBeUndefined();
    expect(e.cover?.color).toBe("#fef3c7");
    expect(e.pageIndex).toBe(2);
  });
});

describe("createAddEdit (Factory)", () => {
  it("tạo thay đổi 'add' tại vị trí bấm với chữ mặc định, Be Vietnam Pro 12pt", () => {
    const e = createAddEdit({ id: "e3", pageIndex: 1, x: 100, y: 500 });
    expect(e.kind).toBe("add");
    expect(e.cover).toBeUndefined();
    expect(e.anchorX).toBe(100);
    expect(e.anchorY).toBe(500);
    expect(e.text).toMatchObject({ x: 100, y: 500, size: 12, color: DEFAULT_TEXT_COLOR, font: "bevietnam" });
    expect(e.text?.lines).toEqual([{ runs: [makeRun(ADD_TEXT_DEFAULT)] }]);
  });
});

describe("applyTextToEdit", () => {
  const replace = createChunkEdit({ id: "e1", pageIndex: 0, chunk, coverColor: "#ffffff", text: textInput() });
  const add = createAddEdit({ id: "e3", pageIndex: 0, x: 100, y: 500 });

  it("replace: cập nhật chữ + đổi màu ô che, giữ vị trí neo", () => {
    const next = applyTextToEdit(replace, {
      ...textInput({ size: 12, color: "#ff0000", textW: 99 }),
      coverColor: "#eeeeee",
    });
    expect(next.kind).toBe("replace");
    expect(next.text).toMatchObject({ x: 56, y: 660, size: 12, color: "#ff0000", font: "bevietnam" });
    expect(next.textW).toBe(99);
    expect(next.cover?.color).toBe("#eeeeee");
    expect(next.anchorX).toBe(56);
  });

  it("replace: nội dung rỗng → chuyển thành 'delete' (bỏ text, vẫn che)", () => {
    const next = applyTextToEdit(replace, { ...textInput({ lines: [{ runs: [] }] }), coverColor: "#ffffff" });
    expect(next.kind).toBe("delete");
    expect(next.text).toBeUndefined();
    expect(next.textW).toBeUndefined();
    expect(next.cover).toBeDefined();
  });

  it("delete: nhập lại chữ → chuyển lại thành 'replace'", () => {
    const del = createChunkEdit({ id: "e2", pageIndex: 0, chunk, coverColor: "#ffffff" });
    const next = applyTextToEdit(del, { ...textInput({ textW: 80 }), coverColor: "#ffffff" });
    expect(next.kind).toBe("replace");
    expect(next.text?.lines[0].runs[0].text).toBe("Số CCCD: 001099999999");
    expect(next.textW).toBe(80);
  });

  it("add: luôn giữ kind 'add'; nội dung rỗng thì textW bỏ trống", () => {
    const next = applyTextToEdit(add, { ...textInput({ lines: [{ runs: [] }] }), coverColor: "#ffffff" });
    expect(next.kind).toBe("add");
    expect(next.text).toBeDefined();
    expect(hasAnyText(next.text!.lines)).toBe(false);
    expect(next.textW).toBeUndefined();
    const next2 = applyTextToEdit(add, { ...textInput({ textW: 42 }), coverColor: "#ffffff" });
    expect(next2.kind).toBe("add");
    expect(next2.textW).toBe(42);
    expect(next2.cover).toBeUndefined();
  });
});

describe("scaleFontSizes (tự thu cỡ chữ)", () => {
  it("thu cả cỡ chung lẫn cỡ riêng của từng run theo cùng tỷ lệ, tối thiểu 4pt", () => {
    const lines: StyledLine[] = [
      { runs: [makeRun("chào", { size: 24 }), makeRun(" bạn", { bold: true })] },
    ];
    const out = scaleFontSizes(lines, 12, 0.5);
    expect(out.size).toBe(6);
    expect(out.lines[0].runs[0].size).toBe(12);
    expect(out.lines[0].runs[1].size).toBeNull();
    expect(out.lines[0].runs[1].bold).toBe(true);
  });

  it("không bao giờ thu nhỏ dưới 4pt", () => {
    const out = scaleFontSizes([{ runs: [makeRun("x", { size: 10 })] }], 12, 0.01);
    expect(out.size).toBe(4);
    expect(out.lines[0].runs[0].size).toBe(4);
  });
});

describe("estimateLinesWidth", () => {
  it("lấy dòng rộng nhất, tính theo cỡ riêng của từng run", () => {
    const lines: StyledLine[] = [
      { runs: [makeRun("abcd")] },
      { runs: [makeRun("ab"), makeRun("cd", { size: 20 })] },
    ];
    // dòng 2: 2×12×0.55 + 2×20×0.55 = 13.2 + 22 = 35.2
    expect(estimateLinesWidth(lines, 12)).toBeCloseTo(35.2, 5);
    expect(estimateLinesWidth([{ runs: [] }], 12)).toBe(0);
  });
});
