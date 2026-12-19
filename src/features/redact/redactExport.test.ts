import { describe, expect, it } from "vitest";
import { paintRedactions, redactionRectPx, type Rect } from "./redactExport";

describe("redactionRectPx", () => {
  it("đổi toạ độ chuẩn hoá 0..1 sang pixel, làm tròn ra ngoài để phủ kín khung", () => {
    expect(redactionRectPx({ x: 0.1, y: 0.2, w: 0.5, h: 0.25 }, 1000, 800)).toEqual({
      x: 100,
      y: 160,
      w: 500,
      h: 200,
    });
    // 0.333 * 100 = 33.3 → floor 33; rộng 0.333 * 100 = 33.3 → ceil 34
    expect(redactionRectPx({ x: 0.333, y: 0.333, w: 0.333, h: 0.333 }, 100, 100)).toEqual({
      x: 33,
      y: 33,
      w: 34,
      h: 34,
    });
  });
});

describe("paintRedactions", () => {
  it("tô đen từng khung che bằng fillRect với toạ độ pixel đã làm tròn", () => {
    const calls: number[][] = [];
    let fill = "";
    const ctx = {
      set fillStyle(v: string) {
        fill = v;
      },
      get fillStyle() {
        return fill;
      },
      fillRect(x: number, y: number, w: number, h: number) {
        calls.push([x, y, w, h]);
      },
    };
    const rects: Rect[] = [
      { id: "r1", x: 0, y: 0, w: 0.5, h: 0.5 },
      { id: "r2", x: 0.25, y: 0.5, w: 0.5, h: 0.25 },
    ];
    paintRedactions(ctx, rects, 200, 100);
    expect(fill).toBe("#000000");
    expect(calls).toEqual([
      [0, 0, 100, 50],
      [50, 50, 100, 25],
    ]);
  });

  it("không vẽ gì khi trang không có khung che", () => {
    const calls: number[][] = [];
    const ctx = { fillStyle: "", fillRect: (...a: number[]) => calls.push(a) };
    paintRedactions(ctx, [], 200, 100);
    expect(calls).toEqual([]);
  });
});
