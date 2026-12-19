import { describe, expect, it } from "vitest";
import { hexToPdfRgb } from "./pdfColor";

describe("hexToPdfRgb", () => {
  it("đổi đúng mã hex 6 chữ số (có hoặc không có dấu #)", () => {
    const c = hexToPdfRgb("#3368f6");
    expect(c.red).toBeCloseTo(0x33 / 255, 5);
    expect(c.green).toBeCloseTo(0x68 / 255, 5);
    expect(c.blue).toBeCloseTo(0xf6 / 255, 5);
    expect(hexToPdfRgb("ffffff")).toMatchObject({ red: 1, green: 1, blue: 1 });
    expect(hexToPdfRgb("  #000000 ")).toMatchObject({ red: 0, green: 0, blue: 0 });
  });

  it("màu không hợp lệ → đen", () => {
    expect(hexToPdfRgb("#abc")).toMatchObject({ red: 0, green: 0, blue: 0 });
    expect(hexToPdfRgb("không-phải-màu")).toMatchObject({ red: 0, green: 0, blue: 0 });
    expect(hexToPdfRgb("")).toMatchObject({ red: 0, green: 0, blue: 0 });
  });
});
