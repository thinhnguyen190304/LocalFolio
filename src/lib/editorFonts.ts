import fontkit from "@pdf-lib/fontkit";
import { PDFDocument, type PDFFont } from "pdf-lib";
import arimoRegularUrl from "../assets/fonts/Arimo-Regular.ttf?url";
import arimoBoldUrl from "../assets/fonts/Arimo-Bold.ttf?url";
import arimoItalicUrl from "../assets/fonts/Arimo-Italic.ttf?url";
import arimoBoldItalicUrl from "../assets/fonts/Arimo-BoldItalic.ttf?url";
import tinosRegularUrl from "../assets/fonts/Tinos-Regular.ttf?url";
import tinosBoldUrl from "../assets/fonts/Tinos-Bold.ttf?url";
import tinosItalicUrl from "../assets/fonts/Tinos-Italic.ttf?url";
import tinosBoldItalicUrl from "../assets/fonts/Tinos-BoldItalic.ttf?url";
import cousineRegularUrl from "../assets/fonts/Cousine-Regular.ttf?url";
import cousineBoldUrl from "../assets/fonts/Cousine-Bold.ttf?url";
import cousineItalicUrl from "../assets/fonts/Cousine-Italic.ttf?url";
import cousineBoldItalicUrl from "../assets/fonts/Cousine-BoldItalic.ttf?url";
import beVietnamRegularUrl from "../assets/fonts/BeVietnamPro-Regular.ttf?url";
import beVietnamBoldUrl from "../assets/fonts/BeVietnamPro-SemiBold.ttf?url";
import beVietnamItalicUrl from "../assets/fonts/BeVietnamPro-Italic.ttf?url";
import beVietnamBoldItalicUrl from "../assets/fonts/BeVietnamPro-SemiBoldItalic.ttf?url";

/**
 * Bộ font cho tính năng Sửa chữ PDF (đủ 4 kiểu thường / đậm / nghiêng / đậm nghiêng):
 * - sans  : Arimo  (OFL) — cùng số đo với Arial / Helvetica
 * - serif : Tinos  (OFL) — cùng số đo với Times New Roman
 * - mono  : Cousine (OFL) — cùng số đo với Courier New
 * - bevietnam: Be Vietnam Pro (OFL) — font của app
 */
export type EditorFontId = "bevietnam" | "sans" | "serif" | "mono";
export type EditorFontStyle = "regular" | "bold" | "italic" | "bolditalic";

export function styleFromFlags(bold: boolean, italic: boolean): EditorFontStyle {
  if (bold && italic) return "bolditalic";
  if (bold) return "bold";
  if (italic) return "italic";
  return "regular";
}

export const EDITOR_FONTS: { id: EditorFontId; label: string; hint: string }[] = [
  { id: "bevietnam", label: "Be Vietnam Pro", hint: "font của app" },
  { id: "sans", label: "Không chân", hint: "Arial / Helvetica" },
  { id: "serif", label: "Có chân", hint: "Times New Roman" },
  { id: "mono", label: "Đơn cách", hint: "Courier New" },
];

const CSS_FAMILY: Record<EditorFontId, string> = {
  bevietnam: "'Be Vietnam Pro', sans-serif",
  sans: "'GTG Sans', sans-serif",
  serif: "'GTG Serif', serif",
  mono: "'GTG Mono', monospace",
};

export function editorFontCss(id: EditorFontId): string {
  return CSS_FAMILY[id] ?? CSS_FAMILY.sans;
}

const URLS: Record<EditorFontId, Record<EditorFontStyle, string>> = {
  bevietnam: {
    regular: beVietnamRegularUrl,
    bold: beVietnamBoldUrl,
    italic: beVietnamItalicUrl,
    bolditalic: beVietnamBoldItalicUrl,
  },
  sans: { regular: arimoRegularUrl, bold: arimoBoldUrl, italic: arimoItalicUrl, bolditalic: arimoBoldItalicUrl },
  serif: { regular: tinosRegularUrl, bold: tinosBoldUrl, italic: tinosItalicUrl, bolditalic: tinosBoldItalicUrl },
  mono: {
    regular: cousineRegularUrl,
    bold: cousineBoldUrl,
    italic: cousineItalicUrl,
    bolditalic: cousineBoldItalicUrl,
  },
};

const bytesCache = new Map<string, Uint8Array>();
const loading = new Map<string, Promise<Uint8Array>>();
const keyOf = (id: EditorFontId, style: EditorFontStyle) => `${id}-${style}`;

export async function loadEditorFontBytes(id: EditorFontId, style: EditorFontStyle): Promise<Uint8Array> {
  const key = keyOf(id, style);
  const cached = bytesCache.get(key);
  if (cached) return cached;
  let p = loading.get(key);
  if (!p) {
    p = fetch(URLS[id]?.[style] ?? URLS.sans.regular).then(async (res) => {
      if (!res.ok) throw new Error(`Không nạp được font (HTTP ${res.status})`);
      const bytes = new Uint8Array(await res.arrayBuffer());
      bytesCache.set(key, bytes);
      return bytes;
    });
    loading.set(key, p);
  }
  return p;
}

/* ----------------------- Đo bề rộng chữ đúng theo pdf-lib ----------------------- */

const measureFonts = new Map<string, PDFFont>();
let measureDoc: PDFDocument | null = null;

/** Lấy PDFFont dùng để đo chữ (cache theo font + kiểu chữ). */
export async function getEditorMeasureFont(id: EditorFontId, style: EditorFontStyle): Promise<PDFFont> {
  const key = keyOf(id, style);
  let font = measureFonts.get(key);
  if (!font) {
    if (!measureDoc) {
      measureDoc = await PDFDocument.create();
      measureDoc.registerFontkit(fontkit);
    }
    font = await measureDoc.embedFont(await loadEditorFontBytes(id, style), { subset: true });
    measureFonts.set(key, font);
  }
  return font;
}

export function measureEditorText(font: PDFFont, text: string, sizePt: number): number {
  if (!text) return 0;
  return font.widthOfTextAtSize(text, sizePt);
}

/* ------------------------------ Nhận diện font gốc ------------------------------ */

export type FontLikeInfo = {
  name?: string;
  fallbackName?: string;
  bold?: boolean;
  black?: boolean;
  italic?: boolean;
  isSerifFont?: boolean;
  isMonospace?: boolean;
};

export type DetectedFont = { family: EditorFontId; bold: boolean; italic: boolean };

/** Đoán font gần nhất với font gốc của đoạn chữ (từ thông tin font pdf.js trả về). */
export function detectEditorFont(info: FontLikeInfo | null | undefined): DetectedFont {
  const name = (info?.name ?? "").toLowerCase();
  const fb = (info?.fallbackName ?? "").toLowerCase();

  let family: EditorFontId;
  if (/bevietnam|be vietnam/.test(name)) {
    family = "bevietnam";
  } else if (info?.isMonospace || /mono|courier|consol|cousine/.test(name) || fb.includes("mono")) {
    family = "mono";
  } else if (/sans|arial|helvet|calibri|segoe|verdana|tahoma|roboto|inter|noto|open ?sans|lato|arimo/.test(name)) {
    family = "sans";
  } else if (
    /serif|times|roman|cambria|georgia|garamond|palatino|book|minion|tinos/.test(name) ||
    (fb.includes("serif") && !fb.includes("sans-serif")) ||
    info?.isSerifFont
  ) {
    family = "serif";
  } else {
    family = "sans";
  }

  const bold = !!(info?.bold || info?.black || /bold|black|heavy|semibold|demibold|extrabold|ultrabold/.test(name));
  const italic = !!(info?.italic || /italic|oblique/.test(name));
  return { family, bold, italic };
}
