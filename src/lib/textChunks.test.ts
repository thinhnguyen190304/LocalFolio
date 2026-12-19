import { describe, expect, it } from "vitest";
import { buildTextChunks, cleanupSplitWords, mergeLineItems, nearestChunk, type RawTextItem } from "./textChunks";

const item = (str: string, x: number, baselineY: number, width: number, fontSize = 11): RawTextItem => ({
  str,
  x,
  baselineY,
  width,
  fontSize,
});

describe("mergeLineItems", () => {
  it("gộp mảnh chữ cùng dòng bị pdf.js tách rời ('Kính g' + 'ửi:') thành một dòng liền", () => {
    // "Kính g" rộng 30pt, "ửi:" bắt đầu ngay sau đó (gap = 0) -> gộp không thêm dấu cách
    const merged = mergeLineItems([item("Kính g", 50, 700, 30), item("ửi:", 80, 700, 16)]);
    expect(merged).toHaveLength(1);
    expect(merged[0].str).toBe("Kính gửi:");
    expect(merged[0].x).toBe(50);
    expect(merged[0].width).toBe(46);
    expect(merged[0].baselineY).toBe(700);
  });

  it("từ bị tách từng ký tự có giãn nhẹ ('n' + 'ă' + 'm') vẫn gộp liền thành 'năm', KHÔNG thành 'n ă m'", () => {
    // Mỗi ký tự rộng ~7-9pt, ký tự sau bắt đầu cách ký tự trước 2pt (≈ 0.18 em — giãn chữ nhẹ)
    const merged = mergeLineItems([item("n", 50, 700, 7), item("ă", 59, 700, 8), item("m", 69, 700, 9)]);
    expect(merged).toHaveLength(1);
    expect(merged[0].str).toBe("năm");
    expect(merged[0].width).toBe(28);
  });

  it("cả câu tách từng ký tự có giãn nhẹ vẫn ra đúng chữ, không chèn dấu cách thừa", () => {
    const letters: RawTextItem[] = [];
    let x = 50;
    for (const ch of "năm") {
      letters.push(item(ch, x, 700, 7));
      x += 9; // gap 2pt giữa các ký tự
    }
    expect(mergeLineItems(letters)[0].str).toBe("năm");
  });

  it("chèn dấu cách khi hai từ cách nhau một khoảng hở rõ ràng (≥ 0.45 em)", () => {
    // "Kính" rộng 22pt, "gửi:" bắt đầu ở 78 -> gap 6pt ≈ 0.55em
    const merged = mergeLineItems([item("Kính", 50, 700, 22), item("gửi:", 78, 700, 20)]);
    expect(merged).toHaveLength(1);
    expect(merged[0].str).toBe("Kính gửi:");
  });

  it("mảnh chỉ chứa dấu cách giữa hai từ -> chèn đúng một dấu cách", () => {
    const merged = mergeLineItems([item("Kính", 50, 700, 22), item(" ", 72, 700, 3), item("gửi:", 75, 700, 20)]);
    expect(merged).toHaveLength(1);
    expect(merged[0].str).toBe("Kính gửi:");
    expect(merged[0].width).toBe(45);
  });

  it("không chèn thêm dấu cách nếu chuỗi đã có sẵn", () => {
    const merged = mergeLineItems([item("Kính ", 50, 700, 26), item("gửi:", 77, 700, 20)]);
    expect(merged).toHaveLength(1);
    expect(merged[0].str).toBe("Kính gửi:");
  });

  it("gộp nhiều mảnh liên tiếp (tách theo từng chữ cái, có mảnh dấu cách) thành cả dòng", () => {
    const parts = ["K", "í", "n", "h", " ", "g", "ử", "i", ":"].map((ch, i) => item(ch, 50 + i * 6, 700, 6));
    const merged = mergeLineItems(parts);
    expect(merged).toHaveLength(1);
    expect(merged[0].str).toBe("Kính gửi:");
    expect(merged[0].width).toBe(54);
  });

  it("không gộp hai cột chữ cách xa nhau (gap > 1.25em)", () => {
    const merged = mergeLineItems([item("Họ tên:", 50, 700, 40), item("NGUYỄN VĂN AN", 200, 700, 90)]);
    expect(merged).toHaveLength(2);
    expect(merged.map((m) => m.str)).toEqual(["Họ tên:", "NGUYỄN VĂN AN"]);
  });

  it("không gộp hai dòng khác baseline", () => {
    const merged = mergeLineItems([item("Dòng một", 50, 700, 50), item("Dòng hai", 50, 686, 50)]);
    expect(merged).toHaveLength(2);
  });

  it("bỏ mảnh trùng lặp in đè (fake-bold) để chữ không bị nhân đôi", () => {
    const merged = mergeLineItems([
      item("Kính gửi:", 50, 700, 60),
      item("Kính gửi:", 50.4, 700.2, 60),
      item("ông A", 116.5, 700, 30), // gap 6.5pt ≈ 0.59em -> có dấu cách
    ]);
    expect(merged).toHaveLength(1);
    expect(merged[0].str).toBe("Kính gửi: ông A");
  });

  it("sắp xếp lại các mảnh không theo thứ tự đọc", () => {
    const merged = mergeLineItems([item("gửi:", 78, 700, 20), item("Kính", 50, 700, 22), item("Dòng dưới", 50, 680, 50)]);
    expect(merged.map((m) => m.str)).toEqual(["Kính gửi:", "Dòng dưới"]);
  });
});

describe("cleanupSplitWords (pdf.js chèn dấu cách giữa ký tự bị giãn nhẹ)", () => {
  it("'n ă m 2026 là năm kiểm thử' -> 'năm 2026 là năm kiểm thử'", () => {
    expect(cleanupSplitWords("n ă m 2026 là năm kiểm thử")).toBe("năm 2026 là năm kiểm thử");
  });

  it("gộp cả dãy ký tự đơn ở cuối câu / trước dấu câu", () => {
    expect(cleanupSplitWords("ở x ã P h ú T h ọ")).toBe("ở xã Phú Thọ");
    expect(cleanupSplitWords("t ê n: Nguyễn")).toBe("tên: Nguyễn");
  });

  it("KHÔNG đụng tới từ một chữ cái hợp lệ đứng trước từ nhiều chữ", () => {
    expect(cleanupSplitWords("à này em ơi")).toBe("à này em ơi");
    expect(cleanupSplitWords("ý kiến của ông A")).toBe("ý kiến của ông A");
    expect(cleanupSplitWords("Kính gửi: ông Nguyễn Văn An")).toBe("Kính gửi: ông Nguyễn Văn An");
  });

  it("không đụng tới chữ số tách rời", () => {
    expect(cleanupSplitWords("n ă m 2 0 2 6")).toBe("năm 2 0 2 6");
  });

  it("buildTextChunks áp dụng cleanup cho cả dòng lấy từ pdf.js", () => {
    const chunks = buildTextChunks([item("n ă m 2026 là năm kiểm thử", 56, 720, 186.3)], 0);
    expect(chunks[0].str).toBe("năm 2026 là năm kiểm thử");
  });
});

describe("nearestChunk", () => {
  const chunks = buildTextChunks(
    [
      item("Dòng trên cùng", 50, 700, 90),
      item("Số CCCD: 001099012345", 50, 660, 138),
      item("Số tài khoản: 0123456789", 50, 640, 150), // dòng sát nhau (20pt)
    ],
    0,
  );

  it("bấm đúng tâm dòng 'Số CCCD' chọn đúng dòng đó", () => {
    const c = nearestChunk(chunks, 100, 660 + 11 * 0.32);
    expect(c?.str).toBe("Số CCCD: 001099012345");
  });

  it("bấm lệch lên trên trong phạm vi dòng vẫn chọn đúng dòng", () => {
    const c = nearestChunk(chunks, 100, 660 + 9);
    expect(c?.str).toBe("Số CCCD: 001099012345");
  });

  it("bấm hơi lệch phải quá cuối dòng (trong ~1.25em) vẫn chọn dòng đó", () => {
    const c = nearestChunk(chunks, 50 + 138 + 8, 660 + 3.5);
    expect(c?.str).toBe("Số CCCD: 001099012345");
  });

  it("bấm vào khoảng trống xa chữ trả về null", () => {
    expect(nearestChunk(chunks, 400, 400)).toBeNull();
  });

  it("hai dòng sát nhau: bấm gần dòng dưới chọn dòng dưới, gần dòng trên chọn dòng trên", () => {
    const lower = nearestChunk(chunks, 100, 640 + 2);
    const upper = nearestChunk(chunks, 100, 660 - 2);
    expect(lower?.str).toBe("Số tài khoản: 0123456789");
    expect(upper?.str).toBe("Số CCCD: 001099012345");
  });
});
