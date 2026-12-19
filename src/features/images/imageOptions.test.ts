import { describe, expect, it } from "vitest";
import { MAX_EDGE_MAX, MAX_EDGE_MIN, countWillResize, resolveMaxEdge } from "./imageOptions";

describe("resolveMaxEdge", () => {
  it("ô tự nhập rỗng → dùng preset đang chọn", () => {
    expect(resolveMaxEdge("", 1920)).toEqual({ effectiveMaxEdge: 1920, customOutOfRange: false });
    expect(resolveMaxEdge("", 0)).toEqual({ effectiveMaxEdge: 0, customOutOfRange: false });
  });

  it("tự nhập 0 → giữ nguyên kích thước gốc", () => {
    expect(resolveMaxEdge("0", 1920)).toEqual({ effectiveMaxEdge: 0, customOutOfRange: false });
  });

  it("tự nhập trong khoảng 16–30000 → dùng đúng giá trị", () => {
    expect(resolveMaxEdge("1600", 1920)).toEqual({ effectiveMaxEdge: 1600, customOutOfRange: false });
    expect(resolveMaxEdge(String(MAX_EDGE_MIN), 1920)).toEqual({ effectiveMaxEdge: MAX_EDGE_MIN, customOutOfRange: false });
    expect(resolveMaxEdge(String(MAX_EDGE_MAX), 1920)).toEqual({ effectiveMaxEdge: MAX_EDGE_MAX, customOutOfRange: false });
  });

  it("tự nhập vượt khoảng → kẹp về biên và báo customOutOfRange", () => {
    expect(resolveMaxEdge("5", 1920)).toEqual({ effectiveMaxEdge: MAX_EDGE_MIN, customOutOfRange: true });
    expect(resolveMaxEdge("99999", 1920)).toEqual({ effectiveMaxEdge: MAX_EDGE_MAX, customOutOfRange: true });
  });
});

describe("countWillResize", () => {
  const entries = [
    { supported: true, width: 4000, height: 3000 },
    { supported: true, width: 800, height: 600 },
    { supported: true, width: 0, height: 0 },
    { supported: false, width: 0, height: 0 },
  ];

  it("đếm ảnh có cạnh dài hơn ngưỡng (chỉ ảnh hỗ trợ, đã đọc được kích thước)", () => {
    expect(countWillResize(entries, 1920)).toBe(1);
    expect(countWillResize(entries, 800)).toBe(1);
    expect(countWillResize(entries, 799)).toBe(2);
  });

  it("ngưỡng 0 (giữ nguyên) → không ảnh nào bị thu nhỏ", () => {
    expect(countWillResize(entries, 0)).toBe(0);
  });
});
