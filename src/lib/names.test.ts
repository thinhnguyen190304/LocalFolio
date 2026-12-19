import { describe, expect, it } from "vitest";
import { baseName, dirOf, extOf, joinPath, stemOf, suggestOutputPath } from "./names";

describe("names", () => {
  it("tách tên, thư mục, đuôi trên đường dẫn Windows có dấu", () => {
    const p = "C:\\Users\\thinh\\Hồ sơ\\Đơn xin việc (bản 2).PDF";
    expect(dirOf(p)).toBe("C:\\Users\\thinh\\Hồ sơ");
    expect(baseName(p)).toBe("Đơn xin việc (bản 2).PDF");
    expect(stemOf(p)).toBe("Đơn xin việc (bản 2)");
    expect(extOf(p)).toBe("pdf");
  });

  it("ghép đường dẫn theo đúng dấu phân cách", () => {
    expect(joinPath("C:\\A\\B", "x.pdf")).toBe("C:\\A\\B\\x.pdf");
    expect(joinPath("C:\\A\\B\\", "x.pdf")).toBe("C:\\A\\B\\x.pdf");
    expect(joinPath("/home/a", "x.pdf")).toBe("/home/a/x.pdf");
  });

  it("gợi ý tên file mới cạnh file gốc", () => {
    expect(suggestOutputPath("C:\\Hồ sơ\\cccd.jpg", "_ghep-A4", "pdf")).toBe("C:\\Hồ sơ\\cccd_ghep-A4.pdf");
  });
});
