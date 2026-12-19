import { describe, expect, it } from "vitest";
import { detectEditorFont, styleFromFlags } from "./editorFonts";

describe("detectEditorFont", () => {
  it("nhận đúng Arial / Helvetica / Calibri → sans", () => {
    expect(detectEditorFont({ name: "ArialMT" })).toEqual({ family: "sans", bold: false, italic: false });
    expect(detectEditorFont({ name: "Helvetica" })).toEqual({ family: "sans", bold: false, italic: false });
    expect(detectEditorFont({ name: "ABCDEF+Calibri" })).toEqual({ family: "sans", bold: false, italic: false });
    expect(detectEditorFont({ name: "Arial-BoldMT" })).toEqual({ family: "sans", bold: true, italic: false });
    expect(detectEditorFont({ name: "Arial-BoldItalicMT" })).toEqual({ family: "sans", bold: true, italic: true });
    expect(detectEditorFont({ name: "Arial-ItalicMT" })).toEqual({ family: "sans", bold: false, italic: true });
  });

  it("nhận đúng Times New Roman / Tinos / Cambria → serif (kèm đậm / nghiêng)", () => {
    expect(detectEditorFont({ name: "TimesNewRomanPSMT" })).toEqual({ family: "serif", bold: false, italic: false });
    expect(detectEditorFont({ name: "ABCDEF+TimesNewRomanPS-BoldMT" })).toEqual({ family: "serif", bold: true, italic: false });
    expect(detectEditorFont({ name: "TimesNewRomanPS-ItalicMT" })).toEqual({ family: "serif", bold: false, italic: true });
    expect(detectEditorFont({ name: "TimesNewRomanPS-BoldItalicMT" })).toEqual({ family: "serif", bold: true, italic: true });
    expect(detectEditorFont({ name: "Tinos-Regular" })).toEqual({ family: "serif", bold: false, italic: false });
    expect(detectEditorFont({ name: "Tinos-Bold" })).toEqual({ family: "serif", bold: true, italic: false });
    expect(detectEditorFont({ name: "Cambria" })).toEqual({ family: "serif", bold: false, italic: false });
  });

  it("nhận đúng Courier / Consolas / Cousine → mono", () => {
    expect(detectEditorFont({ name: "CourierNewPSMT" })).toEqual({ family: "mono", bold: false, italic: false });
    expect(detectEditorFont({ name: "Consolas-Bold" })).toEqual({ family: "mono", bold: true, italic: false });
    expect(detectEditorFont({ name: "Cousine-Regular" })).toEqual({ family: "mono", bold: false, italic: false });
    expect(detectEditorFont({ name: "Cousine-Italic" })).toEqual({ family: "mono", bold: false, italic: true });
  });

  it("nhận đúng Be Vietnam Pro (thường / đậm / nghiêng)", () => {
    expect(detectEditorFont({ name: "BeVietnamPro-Regular" })).toEqual({ family: "bevietnam", bold: false, italic: false });
    expect(detectEditorFont({ name: "BeVietnamPro-SemiBold" })).toEqual({ family: "bevietnam", bold: true, italic: false });
    expect(detectEditorFont({ name: "BeVietnamPro-Italic" })).toEqual({ family: "bevietnam", bold: false, italic: true });
    expect(detectEditorFont({ name: "BeVietnamPro-SemiBoldItalic" })).toEqual({ family: "bevietnam", bold: true, italic: true });
  });

  it("dùng cờ isSerifFont / isMonospace / bold / italic khi tên font không rõ", () => {
    expect(detectEditorFont({ name: "ABCDEF+CustomFont", isSerifFont: true })).toEqual({ family: "serif", bold: false, italic: false });
    expect(detectEditorFont({ name: "ABCDEF+CustomFont", isMonospace: true })).toEqual({ family: "mono", bold: false, italic: false });
    expect(detectEditorFont({ name: "ABCDEF+CustomFont", bold: true })).toEqual({ family: "sans", bold: true, italic: false });
    expect(detectEditorFont({ name: "ABCDEF+CustomFont", italic: true })).toEqual({ family: "sans", bold: false, italic: true });
    expect(detectEditorFont({ name: "ABCDEF+CustomFont", fallbackName: "serif" })).toEqual({ family: "serif", bold: false, italic: false });
  });

  it("không có thông tin font → mặc định sans, không đậm, không nghiêng", () => {
    expect(detectEditorFont(null)).toEqual({ family: "sans", bold: false, italic: false });
    expect(detectEditorFont({})).toEqual({ family: "sans", bold: false, italic: false });
  });
});

describe("styleFromFlags", () => {
  it("ánh xạ đúng 4 kiểu chữ", () => {
    expect(styleFromFlags(false, false)).toBe("regular");
    expect(styleFromFlags(true, false)).toBe("bold");
    expect(styleFromFlags(false, true)).toBe("italic");
    expect(styleFromFlags(true, true)).toBe("bolditalic");
  });
});
