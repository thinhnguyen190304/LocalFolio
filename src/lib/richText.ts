/**
 * Mô hình chữ có định dạng cho ô "Chữ mới" (soạn thảo trực tiếp kiểu Word — không còn cú pháp **…**):
 * mỗi dòng gồm nhiều run; mỗi run có đậm / nghiêng / cỡ chữ riêng (size = null → dùng cỡ chung của cả đoạn).
 */
export type StyledRun = { text: string; bold: boolean; italic: boolean; size: number | null };
export type StyledLine = { runs: StyledRun[] };
export type RunStyle = { bold: boolean; italic: boolean; size: number | null };

export function makeRun(text: string, style?: Partial<RunStyle>): StyledRun {
  return { text, bold: style?.bold ?? false, italic: style?.italic ?? false, size: style?.size ?? null };
}

const sameStyle = (a: StyledRun, b: StyledRun) => a.bold === b.bold && a.italic === b.italic && a.size === b.size;

/** Gộp các run liền kề cùng kiểu, bỏ run rỗng. */
export function normalizeRuns(runs: StyledRun[]): StyledRun[] {
  const out: StyledRun[] = [];
  for (const r of runs) {
    if (!r.text) continue;
    const last = out[out.length - 1];
    if (last && sameStyle(last, r)) last.text += r.text;
    else out.push({ ...r });
  }
  return out;
}

/** Chuẩn hoá danh sách dòng: bỏ dòng trống thừa ở cuối, luôn còn ít nhất 1 dòng. */
export function normalizeLines(lines: (StyledRun[] | StyledLine)[]): StyledLine[] {
  const arr = lines.map((l) => ({ runs: normalizeRuns(Array.isArray(l) ? l : (l as StyledLine).runs) }));
  while (arr.length > 1 && arr[arr.length - 1].runs.length === 0) arr.pop();
  return arr.length > 0 ? arr : [{ runs: [] }];
}

export function hasAnyText(lines: StyledLine[]): boolean {
  return lines.some((l) => l.runs.some((r) => r.text.trim().length > 0));
}

/** Đổi kiểu cho toàn bộ run (dùng khi không bôi đen gì: B / I / cỡ chữ áp cho cả đoạn). */
export function mapAllRuns(lines: StyledLine[], fn: (r: StyledRun) => StyledRun): StyledLine[] {
  return normalizeLines(lines.map((l) => ({ runs: l.runs.map(fn) })));
}

export function isAllBold(lines: StyledLine[]): boolean {
  const runs = lines.flatMap((l) => l.runs);
  return runs.length > 0 && runs.every((r) => r.bold);
}

export function isAllItalic(lines: StyledLine[]): boolean {
  const runs = lines.flatMap((l) => l.runs);
  return runs.length > 0 && runs.every((r) => r.italic);
}

/** Bật/tắt in đậm cho cả đoạn: tất cả đang đậm thì bỏ đậm hết, ngược lại đậm hết. */
export function toggleAllBold(lines: StyledLine[]): StyledLine[] {
  const next = !isAllBold(lines);
  return mapAllRuns(lines, (r) => ({ ...r, bold: next }));
}

export function toggleAllItalic(lines: StyledLine[]): StyledLine[] {
  const next = !isAllItalic(lines);
  return mapAllRuns(lines, (r) => ({ ...r, italic: next }));
}

export function setAllSize(lines: StyledLine[], size: number | null): StyledLine[] {
  return mapAllRuns(lines, (r) => ({ ...r, size }));
}

/* --------------------------- HTML cho ô soạn thảo WYSIWYG --------------------------- */

function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/** Tạo HTML cho contenteditable: mỗi dòng 1 <div>, mỗi run 1 <span> style inline (font-weight luôn ghi rõ). */
export function linesToHtml(lines: StyledLine[]): string {
  return normalizeLines(lines)
    .map((line) => {
      const inner = line.runs
        .map((r) => {
          const styles = [`font-weight:${r.bold ? 700 : 400}`];
          if (r.italic) styles.push("font-style:italic");
          if (r.size != null) styles.push(`font-size:${r.size}pt`);
          return `<span style="${styles.join(";")}">${escapeHtml(r.text)}</span>`;
        })
        .join("");
      return `<div>${inner || "<br>"}</div>`;
    })
    .join("");
}

const pxToPt = (px: number) => Math.round(px * 0.75 * 10) / 10;

function styleFromElement(el: Element, parent: RunStyle): RunStyle {
  let { bold, italic, size } = parent;
  const tag = el.tagName.toLowerCase();
  if (tag === "b" || tag === "strong") bold = true;
  if (tag === "i" || tag === "em") italic = true;
  const html = el as HTMLElement;
  const fw = html.style?.fontWeight;
  if (fw) {
    if (fw === "bold" || fw === "bolder" || Number(fw) >= 600) bold = true;
    else if (fw === "normal" || fw === "lighter" || Number(fw) < 600) bold = false;
  }
  const fs = html.style?.fontStyle;
  if (fs === "italic" || fs === "oblique") italic = true;
  else if (fs === "normal") italic = false;
  const fz = html.style?.fontSize;
  if (fz) {
    const m = /^([\d.]+)(pt|px)$/.exec(fz);
    if (m) size = m[2] === "pt" ? parseFloat(m[1]) : pxToPt(parseFloat(m[1]));
  }
  return { bold, italic, size };
}

/** Đọc HTML của ô soạn thảo (contenteditable) thành các dòng + run. Chạy trong trình duyệt (DOMParser). */
export function htmlToStyledLines(html: string): StyledLine[] {
  const doc = new DOMParser().parseFromString(`<div id="rt-root">${html}</div>`, "text/html");
  const root = doc.getElementById("rt-root");
  if (!root) return [{ runs: [] }];
  const lines: StyledRun[][] = [];
  let current: StyledRun[] = [];
  const flush = () => {
    lines.push(current);
    current = [];
  };
  const pushText = (text: string, st: RunStyle) => {
    const t = text.replace(/\u00a0/g, " ");
    if (t) current.push({ text: t, bold: st.bold, italic: st.italic, size: st.size });
  };
  const walkInline = (node: Node, st: RunStyle) => {
    for (const child of Array.from(node.childNodes)) {
      if (child.nodeType === 3) {
        pushText(child.textContent ?? "", st);
      } else if (child.nodeType === 1) {
        const el = child as Element;
        if (el.tagName.toLowerCase() === "br") flush();
        else walkInline(el, styleFromElement(el, st));
      }
    }
  };
  const base: RunStyle = { bold: false, italic: false, size: null };
  for (const child of Array.from(root.childNodes)) {
    if (child.nodeType === 3) {
      pushText(child.textContent ?? "", base);
    } else if (child.nodeType === 1) {
      const el = child as Element;
      const tag = el.tagName.toLowerCase();
      if (tag === "div" || tag === "p") {
        if (current.length > 0) flush();
        walkInline(el, styleFromElement(el, base));
        if (current.length > 0) flush();
      } else if (tag === "br") {
        flush();
      } else {
        walkInline(el, styleFromElement(el, base));
      }
    }
  }
  if (current.length > 0) flush();
  if (lines.length === 0) lines.push([]);
  return normalizeLines(lines);
}
