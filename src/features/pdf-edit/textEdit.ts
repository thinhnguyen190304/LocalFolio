import {
  getEditorMeasureFont,
  measureEditorText,
  styleFromFlags,
  type EditorFontId,
} from "../../lib/editorFonts";
import { hasAnyText, makeRun, type StyledLine } from "../../lib/richText";
import type { TextChunk } from "../../lib/textChunks";
import { clamp } from "../../lib/utils";

/* --------------------------- Mô hình dữ liệu thay đổi chữ --------------------------- */

/** Ô che đoạn chữ cũ (toạ độ PDF: gốc dưới-trái, pt). */
export type CoverRect = { x: number; y: number; w: number; h: number; color: string };

/** Chữ mới vẽ đè lên trang (toạ độ PDF). */
export type NewText = {
  x: number;
  y: number;
  /** Cỡ chữ chung (run nào không đặt cỡ riêng thì dùng cỡ này). */
  size: number;
  color: string;
  /** Phông chữ dùng để vẽ chữ mới (mặc định nhận theo phông gốc của đoạn chữ). */
  font: EditorFontId;
  /** Nội dung nhiều dòng, mỗi dòng gồm các run có đậm / nghiêng / cỡ chữ riêng (soạn trực tiếp kiểu Word). */
  lines: StyledLine[];
};

export type TextEditKind = "replace" | "delete" | "add";

/**
 * Một thay đổi chữ trên PDF (toạ độ PDF: gốc dưới-trái, đơn vị pt, trang KHÔNG xoay):
 * - replace: che đoạn chữ cũ bằng `cover` rồi vẽ `text` mới tại đúng baseline cũ.
 * - delete: chỉ che đoạn chữ cũ bằng `cover`.
 * - add: chèn `text` mới tại vị trí bất kỳ (không che gì).
 */
export type TextEdit = {
  id: string;
  pageIndex: number;
  kind: TextEditKind;
  itemKey?: string;
  originalText?: string;
  /** Bề rộng (pt) của đoạn chữ gốc — dùng để tự thu cỡ chữ mới cho vừa. */
  originalWidth?: number;
  anchorX: number;
  anchorY: number;
  cover?: CoverRect;
  text?: NewText;
  /** Bề rộng (pt) của dòng chữ mới dài nhất — để khung chọn bao trọn cả phần chữ tràn ra ngoài ô che cũ. */
  textW?: number;
};

export type Selection = { type: "chunk"; chunk: TextChunk } | { type: "edit"; editId: string } | null;

/* ---------------------------------- Hằng số ---------------------------------- */

export const DEFAULT_TEXT_COLOR = "#111827";
export const DEFAULT_COVER_COLOR = "#ffffff";
/** Khoảng cách dòng (theo cỡ chữ chung) — dùng chung cho preview SVG và lúc vẽ PDF. */
export const LINE_HEIGHT = 1.32;
export const MIN_FONT_SIZE = 4;
export const MAX_FONT_SIZE = 200;
/** Các cỡ chữ gợi ý trong thanh công cụ định dạng vùng chọn. */
export const RUN_SIZE_OPTIONS = [8, 9, 10, 11, 12, 14, 16, 18, 20, 24, 28, 32, 36, 48];
export const ADD_TEXT_DEFAULT = "Chữ mới";

/* --------------------------------- Factory ---------------------------------- */

/** Ô che vừa đủ phủ đoạn chữ cũ (kèm đệm nhỏ để phủ cả dấu tiếng Việt). */
export function coverFromChunk(
  c: Pick<TextChunk, "x" | "baselineY" | "width" | "fontSize">,
  color: string,
): CoverRect {
  const padX = 1.2;
  const padY = 1.2;
  const ascent = c.fontSize * 0.9;
  const descent = c.fontSize * 0.28;
  return {
    x: c.x - padX,
    y: c.baselineY - descent - padY,
    w: c.width + padX * 2,
    h: ascent + descent + padY * 2,
    color,
  };
}

export type NewTextInput = {
  size: number;
  color: string;
  font: EditorFontId;
  lines: StyledLine[];
  /** Bề rộng thực đo được của chữ mới (pt). */
  textW?: number;
};

/** Tạo thay đổi cho một đoạn chữ có sẵn: có chữ mới → "replace", không có chữ → "delete" (chỉ che). */
export function createChunkEdit(params: {
  id: string;
  pageIndex: number;
  chunk: TextChunk;
  coverColor: string;
  text?: NewTextInput;
}): TextEdit {
  const { id, pageIndex, chunk, coverColor, text } = params;
  const base = {
    id,
    pageIndex,
    itemKey: chunk.key,
    originalText: chunk.str,
    originalWidth: chunk.width,
    anchorX: chunk.x,
    anchorY: chunk.baselineY,
    cover: coverFromChunk(chunk, coverColor),
  };
  if (!text) return { ...base, kind: "delete" };
  return {
    ...base,
    kind: "replace",
    text: { x: chunk.x, y: chunk.baselineY, size: text.size, color: text.color, font: text.font, lines: text.lines },
    textW: text.textW,
  };
}

/** Tạo thay đổi "Thêm chữ" tại vị trí bấm (pt) với nội dung mặc định. */
export function createAddEdit(params: { id: string; pageIndex: number; x: number; y: number }): TextEdit {
  const { id, pageIndex, x, y } = params;
  return {
    id,
    pageIndex,
    kind: "add",
    anchorX: x,
    anchorY: y,
    text: {
      x,
      y,
      size: 12,
      color: DEFAULT_TEXT_COLOR,
      font: "bevietnam",
      lines: [{ runs: [makeRun(ADD_TEXT_DEFAULT)] }],
    },
  };
}

/**
 * Cập nhật nội dung / định dạng cho một thay đổi đã có (giữ nguyên vị trí neo):
 * - add: luôn là "add" (kể cả khi nội dung rỗng), chữ vẽ tại anchor.
 * - replace / delete: có chữ → "replace", rỗng → "delete"; màu ô che lấy theo `coverColor` mới.
 */
export function applyTextToEdit(edit: TextEdit, input: NewTextInput & { coverColor: string }): TextEdit {
  const hasText = hasAnyText(input.lines);
  const text: NewText = {
    x: edit.anchorX,
    y: edit.anchorY,
    size: input.size,
    color: input.color,
    font: input.font,
    lines: input.lines,
  };
  if (edit.kind === "add") {
    return { ...edit, text, textW: hasText ? input.textW : undefined };
  }
  const cover = edit.cover
    ? { ...edit.cover, color: input.coverColor }
    : coverFromChunk({ x: edit.anchorX, baselineY: edit.anchorY, width: 10, fontSize: input.size }, input.coverColor);
  if (!hasText) return { ...edit, kind: "delete", cover, text: undefined, textW: undefined };
  return { ...edit, kind: "replace", cover, text, textW: input.textW };
}

/* ------------------------------- Đo & thu cỡ chữ ------------------------------- */

export function clampFontSize(size: number): number {
  return clamp(Number.isFinite(size) ? size : 12, MIN_FONT_SIZE, MAX_FONT_SIZE);
}

/**
 * Tự thu cỡ chữ theo tỷ lệ `ratio` (bề rộng dòng cũ / bề rộng chữ mới):
 * cỡ chung nhân theo tỷ lệ (tối thiểu 4pt), cỡ riêng của từng run cũng thu theo cùng tỷ lệ.
 */
export function scaleFontSizes(
  lines: StyledLine[],
  baseSize: number,
  ratio: number,
): { size: number; lines: StyledLine[] } {
  const scaleOne = (v: number) => Math.max(MIN_FONT_SIZE, Math.round(v * ratio * 10) / 10);
  return {
    size: scaleOne(baseSize),
    lines: lines.map((l) => ({
      runs: l.runs.map((r) => ({ ...r, size: r.size != null ? scaleOne(r.size) : null })),
    })),
  };
}

/** Bề rộng (pt) dòng rộng nhất của chữ mới, đo bằng đúng font pdf-lib sẽ dùng khi vẽ. */
export async function measureLinesWidth(
  lines: StyledLine[],
  baseSize: number,
  family: EditorFontId,
): Promise<number> {
  let maxW = 0;
  for (const line of lines) {
    let w = 0;
    for (const r of line.runs) {
      const f = await getEditorMeasureFont(family, styleFromFlags(r.bold, r.italic));
      w += measureEditorText(f, r.text, r.size ?? baseSize);
    }
    maxW = Math.max(maxW, w);
  }
  return maxW;
}

/** Ước lượng bề rộng (pt) khi chưa đo được — dùng để khung chọn bao trọn chữ mới. */
export function estimateLinesWidth(lines: StyledLine[], baseSize: number): number {
  let maxW = 0;
  for (const line of lines) {
    let w = 0;
    for (const r of line.runs) w += r.text.length * (r.size ?? baseSize) * 0.55;
    maxW = Math.max(maxW, w);
  }
  return maxW;
}
