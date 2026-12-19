import { useEffect, useState, type RefObject } from "react";
import {
  htmlToStyledLines,
  isAllBold,
  isAllItalic,
  linesToHtml,
  setAllSize,
  toggleAllBold,
  toggleAllItalic,
  type StyledLine,
} from "../../lib/richText";

export type RichFormatState = { bold: boolean; italic: boolean };

/**
 * Quản lý ô soạn thảo WYSIWYG (contenteditable) kiểu Word:
 * - `loadLines(lines)` đổ nội dung từ mô hình run/dòng vào DOM + cập nhật trạng thái nút B/I.
 * - `readLines()` đọc DOM hiện tại thành mô hình run/dòng.
 * - Có bôi đen chữ trong ô: B / I / cỡ chữ chỉ áp cho phần đang bôi đen (như Word).
 * - Không bôi đen gì: B / I / cỡ chữ áp cho cả đoạn.
 */
export function useRichEditor(opts: {
  editorRef: RefObject<HTMLDivElement | null>;
  /** Đổi khoá này (vd đoạn đang chọn) để đổ lại nội dung vào DOM dù HTML không đổi. */
  resetKey: unknown;
  disabled: boolean;
}) {
  const { editorRef, resetKey, disabled } = opts;
  const [html, setHtml] = useState("");
  const [fmt, setFmt] = useState<RichFormatState>({ bold: false, italic: false });

  // Đổ nội dung HTML vào ô soạn thảo khi đổi đoạn đang sửa hoặc khi định dạng cả đoạn
  useEffect(() => {
    const ed = editorRef.current;
    if (ed && ed.innerHTML !== html) ed.innerHTML = html;
  }, [editorRef, html, resetKey]);

  const loadLines = (lines: StyledLine[]) => {
    setHtml(linesToHtml(lines));
    setFmt({ bold: isAllBold(lines), italic: isAllItalic(lines) });
  };

  const readLines = (): StyledLine[] => {
    const ed = editorRef.current;
    return htmlToStyledLines(ed ? ed.innerHTML : "");
  };

  const getRange = (): Range | null => {
    const ed = editorRef.current;
    const sel = window.getSelection();
    if (!ed || !sel || sel.rangeCount === 0) return null;
    const r = sel.getRangeAt(0);
    if (!ed.contains(r.commonAncestorContainer)) return null;
    return r.cloneRange();
  };

  const restoreRange = (r: Range) => {
    const sel = window.getSelection();
    if (!sel) return;
    sel.removeAllRanges();
    sel.addRange(r);
  };

  /** Cập nhật trạng thái B / I cho thanh công cụ: theo vùng bôi đen, hoặc theo cả đoạn nếu không bôi đen. */
  const syncFmt = () => {
    const ed = editorRef.current;
    if (!ed) return;
    const r = getRange();
    if (r && !r.collapsed) {
      let bold = false;
      let italic = false;
      try {
        bold = document.queryCommandState("bold");
        italic = document.queryCommandState("italic");
      } catch {
        // bỏ qua
      }
      setFmt({ bold, italic });
    } else {
      const lines = readLines();
      setFmt({ bold: isAllBold(lines), italic: isAllItalic(lines) });
    }
  };

  /** Đồng bộ state với DOM vừa định dạng (để lần đổi lựa chọn sau không đổ lại nội dung cũ). */
  const commitDom = (ed: HTMLDivElement) => {
    setHtml(ed.innerHTML);
    window.requestAnimationFrame(syncFmt);
  };

  /**
   * Bật/tắt đậm hoặc nghiêng:
   * - Có bôi đen chữ → chỉ định dạng phần đang bôi đen (execCommand styleWithCSS).
   * - Không bôi đen gì → áp cho cả đoạn (tất cả đang đậm thì bỏ đậm hết, ngược lại đậm hết).
   */
  const toggleInline = (cmd: "bold" | "italic") => {
    if (disabled) return;
    const ed = editorRef.current;
    if (!ed) return;
    const r = getRange();
    if (r && !r.collapsed) {
      ed.focus();
      restoreRange(r);
      document.execCommand("styleWithCSS", false, "true");
      document.execCommand(cmd);
      commitDom(ed);
      return;
    }
    const cur = readLines();
    loadLines(cmd === "bold" ? toggleAllBold(cur) : toggleAllItalic(cur));
  };

  /**
   * Đổi cỡ chữ:
   * - Có bôi đen chữ → đặt cỡ riêng cho phần đó (value "base" = trả về cỡ chung `baseSize`).
   * - Không bôi đen gì → đặt cỡ cho cả đoạn.
   */
  const applyRunSize = (value: string, baseSize: number) => {
    if (disabled || value === "") return;
    const ed = editorRef.current;
    if (!ed) return;
    const explicit = value === "base" ? null : Number(value);
    const r = getRange();
    if (r && !r.collapsed) {
      const span = document.createElement("span");
      span.style.fontSize = `${explicit ?? baseSize}pt`;
      const frag = r.extractContents();
      span.appendChild(frag);
      r.insertNode(span);
      const nr = document.createRange();
      nr.selectNodeContents(span);
      ed.focus();
      restoreRange(nr);
      commitDom(ed);
      return;
    }
    loadLines(setAllSize(readLines(), explicit));
  };

  return { fmt, loadLines, readLines, syncFmt, toggleInline, applyRunSize };
}
