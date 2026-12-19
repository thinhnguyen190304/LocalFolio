/**
 * Ghép các mảnh chữ (text item) của pdf.js thành từng dòng liền mạch và tìm dòng gần điểm bấm.
 * Toạ độ là toạ độ PDF: gốc dưới-trái, y hướng lên, đơn vị pt.
 */
import type { DetectedFont } from "./editorFonts";

export type RawTextItem = {
  str: string;
  x: number;
  baselineY: number;
  width: number;
  fontSize: number;
  /** Phông chữ gần đúng nhận diện được của mảnh chữ này (dùng để thay chữ cùng kiểu). */
  font?: DetectedFont;
};

export type TextChunk = RawTextItem & { key: string; pageIndex: number };

const sameText = (a: string, b: string) => a.trim() === b.trim();
const isBlank = (s: string) => s.trim() === "";

/** Khoảng hở tối thiểu (theo em) để coi là dấu cách giữa hai từ — nhỏ hơn thì chỉ là giãn chữ giữa các ký tự. */
const WORD_GAP_EM = 0.45;
/** Khoảng hở tối đa (theo em) để vẫn gộp vào cùng một dòng; lớn hơn coi như cột khác. */
const COLUMN_GAP_EM = 1.25;

/**
 * Gộp các mảnh chữ cùng dòng (cùng baseline, nằm sát nhau) thành một đoạn liền:
 * - "Kính g" + "ửi:" (gap ≈ 0) → "Kính gửi:" (không chèn thêm gì).
 * - "n" + "ă" + "m" bị pdf.js tách từng ký tự, có giãn nhẹ (gap < 0.45 em) → "năm" (KHÔNG thành "n ă m").
 * - Có mảnh chỉ chứa dấu cách ở giữa, hoặc gap ≥ 0.45 em → chèn 1 dấu cách giữa hai từ.
 * - Gap > 1.25 em (cột bảng, hai cột chữ) → tách thành 2 đoạn riêng.
 * - Mảnh trùng lặp in đè cùng vị trí (chữ "bóng" fake-bold) → bỏ qua để không bị nhân đôi chữ.
 */
export function mergeLineItems(items: RawTextItem[]): RawTextItem[] {
  const sorted = [...items].sort((a, b) =>
    Math.abs(b.baselineY - a.baselineY) > 0.01 ? b.baselineY - a.baselineY : a.x - b.x,
  );

  // Gom thành từng dòng theo baseline (cho phép lệch nhẹ kiểu chữ trên/dưới dòng)
  const lines: RawTextItem[][] = [];
  let current: RawTextItem[] = [];
  let refY = 0;
  let refSize = 0;
  for (const it of sorted) {
    const tol = Math.max(it.fontSize, refSize || it.fontSize) * 0.38;
    if (current.length === 0 || Math.abs(it.baselineY - refY) <= tol) {
      if (current.length === 0) {
        refY = it.baselineY;
        refSize = it.fontSize;
      }
      current.push(it);
      refSize = Math.max(refSize, it.fontSize);
    } else {
      lines.push(current);
      current = [it];
      refY = it.baselineY;
      refSize = it.fontSize;
    }
  }
  if (current.length > 0) lines.push(current);

  const merged: RawTextItem[] = [];
  for (const line of lines) {
    line.sort((a, b) => a.x - b.x);
    let cur: RawTextItem | null = null;
    let last: RawTextItem | null = null;
    let pendingSpace = false;

    for (const it of line) {
      // Mảnh chỉ có dấu cách: ghi nhớ để chèn đúng 1 dấu cách trước từ kế tiếp
      if (isBlank(it.str)) {
        if (cur) pendingSpace = true;
        continue;
      }

      if (!cur || !last) {
        cur = { ...it };
        last = it;
        pendingSpace = false;
        continue;
      }

      // Bỏ mảnh trùng lặp in đè lên mảnh vừa thêm (cùng vị trí, cùng nội dung)
      if (Math.abs(it.x - last.x) < 0.8 && Math.abs(it.baselineY - last.baselineY) < 0.8 && sameText(it.str, last.str)) {
        continue;
      }

      const curEnd = cur.x + cur.width;
      const gap = it.x - curEnd;
      const size = Math.max(cur.fontSize, it.fontSize);
      const columnGap = Math.max(size * COLUMN_GAP_EM, 6);

      if (gap > columnGap) {
        merged.push(cur);
        cur = { ...it };
        last = it;
        pendingSpace = false;
        continue;
      }

      const curEndsWithSpace = /\s$/.test(cur.str);
      const itStartsWithSpace = /^\s/.test(it.str);
      let joiner = "";
      if (!curEndsWithSpace && !itStartsWithSpace) {
        // Chỉ chèn dấu cách khi có mảnh dấu cách rõ ràng, hoặc khoảng hở đủ lớn để là dấu cách giữa từ.
        // Khoảng hở nhỏ hơn (giãn chữ giữa các ký tự) thì nối liền, tránh "n ă m".
        if (pendingSpace || gap >= size * WORD_GAP_EM) joiner = " ";
      }
      pendingSpace = false;
      cur.str = cur.str + joiner + it.str;
      cur.width = Math.max(curEnd, it.x + it.width) - cur.x;
      cur.fontSize = size;
      last = it;
    }
    if (cur) merged.push(cur);
  }

  return merged;
}

/** Các chữ cái đơn thực sự thường đứng một mình như một từ tiếng Việt (a, à, ạ, ở, ơ, ư, ô, ý…) — không gộp vào chữ bên cạnh. */
const SINGLE_WORD_CHARS = new Set("aàạơởợưừôồớờý".split(""));

/**
 * Sửa lỗi pdf.js tự chèn dấu cách giữa các ký tự của cùng một từ khi chữ bị giãn nhẹ:
 * "n ă m 2026" → "năm 2026"; "ở x ã P h ú T h ọ" → "ở xã Phú Thọ"; "t ê n: Nguyễn" → "tên: Nguyễn".
 * Quy tắc: chỉ gộp dãy ≥ 2 "token đơn" (đúng 1 chữ cái, có thể kèm dấu câu như "n:"); chữ in hoa mở nhóm mới;
 * chữ đơn vốn là từ hợp lệ ("ở", "à", "ý"…) đứng riêng một mình, không gộp với chữ bên cạnh.
 */
export function cleanupSplitWords(text: string): string {
  const runRe = /(?<![\p{L}\p{N}])(\p{L})(\p{P}*)(?: (\p{L})(\p{P}*))+(?![\p{L}\p{N}])/gu;
  return text.replace(runRe, (match) => {
    const toks = match.split(" ").map((p) => {
      const m = /^(\p{L})(\p{P}*)$/u.exec(p);
      return { letter: m ? m[1] : p, punct: m ? m[2] : "" };
    });
    const groups: { letter: string; punct: string }[][] = [];
    let cur: { letter: string; punct: string }[] = [];
    for (const tk of toks) {
      const lower = tk.letter.toLocaleLowerCase("vi");
      const isUpper = tk.letter !== lower;
      const isWord = SINGLE_WORD_CHARS.has(lower) && tk.punct === "";
      if (isWord) {
        if (cur.length > 0) {
          groups.push(cur);
          cur = [];
        }
        groups.push([tk]);
        continue;
      }
      if (cur.length > 0 && isUpper) {
        groups.push(cur);
        cur = [];
      }
      cur.push(tk);
    }
    if (cur.length > 0) groups.push(cur);
    return groups
      .map((g) => (g.length >= 2 ? g.map((t) => t.letter + t.punct).join("") : g[0].letter + g[0].punct))
      .join(" ");
  });
}

export function buildTextChunks(items: RawTextItem[], pageIndex: number): TextChunk[] {
  return mergeLineItems(items).map((c, i) => ({
    ...c,
    str: cleanupSplitWords(c.str),
    pageIndex,
    key: `p${pageIndex}-${i}-${c.x.toFixed(1)}-${c.baselineY.toFixed(1)}`,
  }));
}

/**
 * Tìm đoạn chữ gần điểm bấm nhất (toạ độ PDF). Mọi điểm trên / sát dòng chữ đều chọn dòng gần nhất,
 * kể cả khi các dòng sát nhau; bấm quá xa chữ thì trả về null.
 */
export function nearestChunk(chunks: TextChunk[], xPt: number, yPt: number): TextChunk | null {
  let best: TextChunk | null = null;
  let bestScore = Infinity;
  for (const c of chunks) {
    const padX = 3;
    const x0 = c.x - padX;
    const x1 = c.x + c.width + padX;
    const dx = xPt < x0 ? x0 - xPt : xPt > x1 ? xPt - x1 : 0;
    // Tâm dòng chữ nằm trên baseline khoảng 0,32 × cỡ chữ.
    const dy = Math.abs(yPt - (c.baselineY + c.fontSize * 0.32));
    const maxDx = Math.max(c.fontSize * 1.25, 8);
    const maxDy = Math.max(c.fontSize * 1.15, 8);
    if (dx > maxDx || dy > maxDy) continue;
    // Ưu tiên đúng dòng (trục dọc) hơn là lệch ngang.
    const score = Math.hypot(dx, dy * 1.6);
    if (score < bestScore) {
      bestScore = score;
      best = c;
    }
  }
  return best;
}
