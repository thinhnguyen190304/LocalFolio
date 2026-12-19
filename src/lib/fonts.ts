import fontkit from "@pdf-lib/fontkit";
import { PDFDocument, type PDFFont } from "pdf-lib";
import fontUrl from "../assets/fonts/BeVietnamPro-Regular.ttf?url";
import { mmToPt, ptToMm } from "./units";

/**
 * Quản lý font tiếng Việt dùng chung cho preview (SVG/CSS) và xuất PDF (pdf-lib + fontkit).
 * Cùng một file TTF Be Vietnam Pro (OFL) được nhúng vào PDF và dùng để đo chữ.
 */

let fontBytes: Uint8Array | null = null;
let measureFont: PDFFont | null = null;
let metrics: { unitsPerEm: number; ascent: number; descent: number } | null = null;
let loading: Promise<void> | null = null;

async function fetchFontBytes(url: string): Promise<Uint8Array> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Không nạp được font (HTTP ${res.status})`);
  return new Uint8Array(await res.arrayBuffer());
}

/** Nạp font từ asset (hoặc từ bytes truyền vào — dùng cho test). Gọi nhiều lần an toàn. */
export async function ensureFonts(bytes?: Uint8Array): Promise<void> {
  if (bytes && !fontBytes) {
    fontBytes = bytes;
  }
  if (fontBytes && measureFont && metrics) return;
  if (!loading) {
    loading = (async () => {
      if (!fontBytes) fontBytes = await fetchFontBytes(fontUrl);
      if (!measureFont) {
        const doc = await PDFDocument.create();
        doc.registerFontkit(fontkit);
        measureFont = await doc.embedFont(fontBytes, { subset: true });
        const fk = fontkit.create(fontBytes) as unknown as {
          unitsPerEm: number;
          ascent: number;
          descent: number;
        };
        metrics = { unitsPerEm: fk.unitsPerEm, ascent: fk.ascent, descent: fk.descent };
      }
    })();
  }
  await loading;
}

export function getFontBytes(): Uint8Array {
  if (!fontBytes) throw new Error("Font chưa được nạp");
  return fontBytes;
}

/** Bề rộng chữ (mm) đo đúng theo metrics pdf-lib dùng khi vẽ — đảm bảo preview khớp PDF. */
export function measureTextMm(text: string, sizeMm: number): number {
  if (!text) return 0;
  if (!measureFont) return text.length * sizeMm * 0.52;
  return ptToMm(measureFont.widthOfTextAtSize(text, mmToPt(sizeMm)));
}

/**
 * Khoảng cách (mm) từ đường baseline lên tâm thị giác của dòng chữ.
 * Dùng để đặt chữ theo tâm (center) rồi quy về điểm neo baseline cho cả SVG lẫn PDF.
 */
export function opticalCenterHeightMm(sizeMm: number): number {
  if (!metrics || !metrics.unitsPerEm) return sizeMm * 0.35;
  return ((metrics.ascent + metrics.descent) / 2 / metrics.unitsPerEm) * sizeMm;
}
