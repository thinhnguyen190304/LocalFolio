import fontkit from "@pdf-lib/fontkit";
import { PDFDocument } from "pdf-lib";
import {
  loadEditorFontBytes,
  styleFromFlags,
  type EditorFontId,
  type EditorFontStyle,
} from "../../lib/editorFonts";
import { hexToPdfRgb } from "../../lib/pdf/pdfColor";
import { applyPdfMetadata } from "../../lib/pdf/pdfMeta";
import { drawWatermarkOnAllPages } from "../../lib/pdf/pdfWatermark";
import { hasAnyText } from "../../lib/richText";
import type { WatermarkSpec } from "../../lib/cardLayout";
import { LINE_HEIGHT, type TextEdit } from "./textEdit";

/**
 * Áp toàn bộ thay đổi chữ lên file PDF gốc bằng pdf-lib: vẽ ô che rồi vẽ từng dòng / từng run
 * bằng đúng font thường / đậm / nghiêng / đậm-nghiêng + cỡ riêng. Chỉ nhúng những font thực sự dùng
 * (mỗi font + kiểu chữ nhúng 1 lần, subset cho nhẹ file). Nếu bật `watermark` thì đóng chữ mờ chéo lên mọi trang.
 */
export async function buildEditedPdf(opts: {
  sourceBytes: Uint8Array;
  edits: TextEdit[];
  title: string;
  watermark?: WatermarkSpec;
  onProgress?: (done: number, total: number) => void;
}): Promise<Uint8Array> {
  const out = await PDFDocument.load(opts.sourceBytes);
  out.registerFontkit(fontkit);

  const embedded = new Map<string, Awaited<ReturnType<typeof out.embedFont>>>();
  const embedFor = async (id: EditorFontId, style: EditorFontStyle) => {
    const key = `${id}-${style}`;
    let font = embedded.get(key);
    if (!font) {
      font = await out.embedFont(await loadEditorFontBytes(id, style), { subset: true });
      embedded.set(key, font);
    }
    return font;
  };

  let done = 0;
  for (const edit of opts.edits) {
    const page = out.getPage(edit.pageIndex);
    if (edit.cover) {
      page.drawRectangle({
        x: edit.cover.x,
        y: edit.cover.y,
        width: edit.cover.w,
        height: edit.cover.h,
        color: hexToPdfRgb(edit.cover.color),
      });
    }
    if (edit.text && hasAnyText(edit.text.lines)) {
      const family = edit.text.font ?? "bevietnam";
      for (const [lineIndex, line] of edit.text.lines.entries()) {
        const lineY = edit.text.y - lineIndex * edit.text.size * LINE_HEIGHT;
        let lineX = edit.text.x;
        for (const run of line.runs) {
          if (!run.text) continue;
          const runFont = await embedFor(family, styleFromFlags(run.bold, run.italic));
          const runSize = run.size ?? edit.text.size;
          page.drawText(run.text, {
            x: lineX,
            y: lineY,
            size: runSize,
            font: runFont,
            color: hexToPdfRgb(edit.text.color),
          });
          lineX += runFont.widthOfTextAtSize(run.text, runSize);
        }
      }
    }
    done += 1;
    opts.onProgress?.(done, opts.edits.length);
  }

  if (opts.watermark) {
    await drawWatermarkOnAllPages(out, opts.watermark);
  }
  applyPdfMetadata(out, opts.title);
  return out.save({ useObjectStreams: true });
}
