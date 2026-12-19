import type { PDFPageProxy } from "pdfjs-dist";
import { detectEditorFont, type EditorFontId, type FontLikeInfo } from "../../lib/editorFonts";
import { buildTextChunks, type RawTextItem, type TextChunk } from "../../lib/textChunks";

/**
 * Lấy các dòng chữ của 1 trang trong toạ độ PDF (trang không xoay).
 * LƯU Ý 1: pdf.js trả `item.transform` trong hệ toạ độ PDF (gốc dưới-trái, y hướng LÊN):
 * `t[4]` = x, `t[5]` = y của baseline — KHÔNG lật y.
 * LƯU Ý 2: pdf.js thường tách 1 dòng thành nhiều mảnh ("Kính g" + "ửi:"); `buildTextChunks`
 * gộp các mảnh cùng dòng nằm sát nhau thành một đoạn liền để bấm/che/sửa cả dòng.
 */
export async function extractChunks(page: PDFPageProxy, pageIndex: number): Promise<TextChunk[]> {
  const content = await page.getTextContent();
  const raw: RawTextItem[] = [];
  for (const item of content.items) {
    if (!("str" in item)) continue;
    const str = item.str;
    if (str.length === 0) continue;
    const t = item.transform as number[];
    const fontSize = Math.hypot(t[0], t[1]) || item.height || 12;
    const blank = str.trim() === "";
    // Nhận diện phông chữ gốc của mảnh chữ từ thông tin font pdf.js (tên font, cờ serif/mono/bold/italic)
    let font: { family: EditorFontId; bold: boolean; italic: boolean } = { family: "sans", bold: false, italic: false };
    try {
      const fontName = (item as { fontName?: string }).fontName;
      if (fontName && page.commonObjs.has(fontName)) {
        font = detectEditorFont(page.commonObjs.get(fontName) as FontLikeInfo);
      }
    } catch {
      // font chưa sẵn sàng — dùng mặc định
    }
    raw.push({
      // Giữ lại mảnh chỉ chứa dấu cách (đánh dấu chỗ có dấu cách giữa hai từ) để không bị dính chữ.
      str: blank ? " " : str,
      x: t[4],
      baselineY: t[5],
      width: item.width || (blank ? fontSize * 0.25 : fontSize * str.length * 0.5),
      fontSize,
      font,
    });
  }
  return buildTextChunks(raw, pageIndex);
}
