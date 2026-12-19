import { describe, expect, it } from "vitest";
import { parsePageRanges, rangeLabel } from "./pageRange";

describe("parsePageRanges", () => {
  it("parses single pages and ranges", () => {
    const r = parsePageRanges("1-3, 5", 10);
    expect(r.error).toBeUndefined();
    expect(r.ranges).toEqual([
      { from: 1, to: 3 },
      { from: 5, to: 5 },
    ]);
    expect(r.ranges.map(rangeLabel)).toEqual(["1-3", "5"]);
  });

  it("accepts en-dash, spaces, semicolons and extra whitespace", () => {
    const r = parsePageRanges("  1–2 ; 4 — 4  7 ", 10);
    expect(r.error).toBeUndefined();
    expect(r.ranges).toEqual([
      { from: 1, to: 2 },
      { from: 4, to: 4 },
      { from: 7, to: 7 },
    ]);
  });

  it("rejects empty input", () => {
    expect(parsePageRanges("   ", 10).error).toMatch(/Nhập khoảng trang/);
  });

  it("rejects garbage tokens", () => {
    expect(parsePageRanges("1-3, abc", 10).error).toMatch(/Không hiểu "abc"/);
  });

  it("rejects reversed ranges", () => {
    expect(parsePageRanges("5-2", 10).error).toMatch(/ngược thứ tự/);
  });

  it("rejects out-of-range pages", () => {
    expect(parsePageRanges("1-3, 12", 10).error).toMatch(/chỉ có 10 trang/);
  });

  it("rejects page 0", () => {
    expect(parsePageRanges("0-2", 10).error).toMatch(/bắt đầu từ 1/);
  });

  it("rejects when document has no pages", () => {
    expect(parsePageRanges("1", 0).error).toMatch(/Chưa có trang/);
  });
});
