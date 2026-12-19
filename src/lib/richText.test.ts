import { describe, expect, it } from "vitest";
import {
  hasAnyText,
  isAllBold,
  isAllItalic,
  linesToHtml,
  makeRun,
  normalizeLines,
  normalizeRuns,
  setAllSize,
  toggleAllBold,
  toggleAllItalic,
  type StyledLine,
} from "./richText";

const lines = (...ls: ReturnType<typeof makeRun>[][]): StyledLine[] => ls.map((runs) => ({ runs }));

describe("richText: chuẩn hoá run / dòng", () => {
  it("gộp run liền kề cùng kiểu, bỏ run rỗng", () => {
    const out = normalizeRuns([makeRun("chào", { bold: true }), makeRun(""), makeRun(" bạn", { bold: true }), makeRun(" nhé")]);
    expect(out).toEqual([makeRun("chào bạn", { bold: true }), makeRun(" nhé")]);
  });

  it("run khác cỡ chữ / nghiêng thì không gộp", () => {
    const out = normalizeRuns([
      makeRun("a", { size: 12 }),
      makeRun("b", { size: 12 }),
      makeRun("c", { size: 16 }),
      makeRun("d", { italic: true }),
    ]);
    expect(out).toEqual([makeRun("ab", { size: 12 }), makeRun("c", { size: 16 }), makeRun("d", { italic: true })]);
  });

  it("normalizeLines bỏ dòng trống thừa ở cuối và luôn còn ít nhất 1 dòng", () => {
    expect(normalizeLines([[makeRun("A")], [], []])).toEqual([{ runs: [makeRun("A")] }]);
    expect(normalizeLines([[], []])).toEqual([{ runs: [] }]);
  });

  it("hasAnyText phân biệt có chữ / chỉ khoảng trắng", () => {
    expect(hasAnyText(lines([makeRun("  ")]))).toBe(false);
    expect(hasAnyText(lines([makeRun("x")]))).toBe(true);
  });
});

describe("richText: định dạng cả đoạn (khi không bôi đen gì)", () => {
  it("toggleAllBold: chưa đậm hết -> đậm hết; đang đậm hết -> bỏ đậm hết", () => {
    const a = lines([makeRun("chào "), makeRun("bạn", { bold: true })]);
    const b = toggleAllBold(a);
    expect(isAllBold(b)).toBe(true);
    expect(b[0].runs.every((r) => r.bold)).toBe(true);
    const c = toggleAllBold(b);
    expect(isAllBold(c)).toBe(false);
    expect(c[0].runs.every((r) => !r.bold)).toBe(true);
  });

  it("toggleAllItalic tương tự", () => {
    const a = lines([makeRun("chào bạn")]);
    const b = toggleAllItalic(a);
    expect(isAllItalic(b)).toBe(true);
    expect(toggleAllItalic(b)[0].runs[0].italic).toBe(false);
  });

  it("setAllSize đặt cỡ cho mọi run (null = theo cỡ chung)", () => {
    const a = lines([makeRun("chào", { bold: true }), makeRun(" bạn")]);
    expect(setAllSize(a, 18)[0].runs.map((r) => r.size)).toEqual([18, 18]);
    expect(setAllSize(a, null)[0].runs.map((r) => r.size)).toEqual([null, null]);
  });
});

describe("richText: linesToHtml (đổ vào ô soạn thảo WYSIWYG)", () => {
  it("mỗi dòng 1 <div>, mỗi run 1 <span> với font-weight luôn ghi rõ", () => {
    const html = linesToHtml(lines([makeRun("chào", { bold: true }), makeRun(" bạn")], [makeRun("dòng 2", { italic: true, size: 16 })]));
    expect(html).toBe(
      '<div><span style="font-weight:700">chào</span><span style="font-weight:400"> bạn</span></div>' +
        '<div><span style="font-weight:400;font-style:italic;font-size:16pt">dòng 2</span></div>',
    );
  });

  it("escape ký tự HTML đặc biệt (<, >, &)", () => {
    const html = linesToHtml(lines([makeRun("a < b & c > d")]));
    expect(html).toContain("a &lt; b &amp; c &gt; d");
  });

  it("dòng trống -> <br>", () => {
    expect(linesToHtml(lines([], [makeRun("x")]))).toBe("<div><br></div><div><span style=\"font-weight:400\">x</span></div>");
  });
});
