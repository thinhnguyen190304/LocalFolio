import type { RefObject } from "react";
import { Bold, Italic } from "lucide-react";
import { editorFontCss, type EditorFontId } from "../../lib/editorFonts";
import { clamp, cn } from "../../lib/utils";
import { RUN_SIZE_OPTIONS } from "./textEdit";
import type { RichFormatState } from "./useRichEditor";

export type RichTextEditorProps = {
  /** Nhãn phía trên khung soạn thảo. */
  label: string;
  placeholder: string;
  editorRef: RefObject<HTMLDivElement | null>;
  disabled: boolean;
  fmt: RichFormatState;
  fontFamily: EditorFontId;
  /** Cỡ chữ chung (pt) — hiển thị đúng cỡ trong khung khi run không có cỡ riêng. */
  fontSize: number;
  onToggle: (cmd: "bold" | "italic") => void;
  onRunSize: (value: string) => void;
  onSync: () => void;
};

/**
 * Ô "Chữ mới" soạn trực tiếp kiểu Word (WYSIWYG, contenteditable) + thanh công cụ B / I / cỡ chữ.
 * Chỉ là phần hiển thị; logic định dạng nằm ở hook `useRichEditor`.
 */
export function RichTextEditor({
  label,
  placeholder,
  editorRef,
  disabled,
  fmt,
  fontFamily,
  fontSize,
  onToggle,
  onRunSize,
  onSync,
}: RichTextEditorProps) {
  const toolBtn = (active: boolean) =>
    cn(
      "inline-flex h-7 w-8 cursor-pointer items-center justify-center rounded-md border text-xs transition-colors disabled:cursor-not-allowed disabled:opacity-50",
      active ? "border-brand-300 bg-brand-50 text-brand-700" : "border-transparent text-slate-600 hover:bg-slate-200/70",
    );

  return (
    <div>
      <label htmlFor="edit-content" className="mb-1 block text-[11px] font-medium text-slate-500">
        {label}
      </label>
      {/* Thanh công cụ định dạng kiểu Word: bôi đen chữ trong khung rồi bấm B / I / chọn cỡ chữ */}
      <div className="flex items-center gap-1 rounded-t-xl border border-b-0 border-slate-200 bg-slate-50 px-1.5 py-1">
        <button
          type="button"
          data-action="fmt-bold"
          disabled={disabled}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => onToggle("bold")}
          title="In đậm: bôi đen chữ cần đậm rồi bấm (không bôi đen gì thì áp cho cả đoạn)"
          className={toolBtn(fmt.bold)}
        >
          <Bold className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          data-action="fmt-italic"
          disabled={disabled}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => onToggle("italic")}
          title="In nghiêng: bôi đen chữ cần nghiêng rồi bấm (không bôi đen gì thì áp cho cả đoạn)"
          className={toolBtn(fmt.italic)}
        >
          <Italic className="h-3.5 w-3.5" />
        </button>
        <span className="mx-0.5 h-4 w-px bg-slate-200" />
        <select
          data-action="run-size"
          value=""
          disabled={disabled}
          onChange={(e) => onRunSize(e.target.value)}
          title="Cỡ chữ cho phần đang bôi đen (hoặc cả đoạn nếu không bôi đen)"
          className="h-7 cursor-pointer rounded-md border border-slate-200 bg-white px-1.5 text-[11px] text-slate-700 outline-none disabled:cursor-not-allowed disabled:opacity-50"
        >
          <option value="">Cỡ chữ vùng chọn…</option>
          <option value="base">Theo cỡ chung</option>
          {RUN_SIZE_OPTIONS.map((s) => (
            <option key={s} value={String(s)}>
              {s} pt
            </option>
          ))}
        </select>
        <span className="ml-auto hidden text-[10px] text-slate-400 lg:inline">Bôi đen chữ → bấm B / I / cỡ chữ</span>
      </div>
      <div
        id="edit-content"
        ref={editorRef}
        contentEditable={!disabled}
        suppressContentEditableWarning
        spellCheck={false}
        onInput={onSync}
        onKeyUp={onSync}
        onMouseUp={onSync}
        data-placeholder={placeholder}
        className="rich-editor min-h-[78px] max-h-44 w-full overflow-y-auto whitespace-pre-wrap break-words rounded-b-xl border border-slate-200 bg-white px-3 py-2 leading-snug text-slate-800 outline-none transition-colors focus:border-brand-400 focus:ring-2 focus:ring-brand-100"
        style={{
          fontFamily: editorFontCss(fontFamily),
          fontSize: `${clamp(Number.isFinite(fontSize) ? fontSize : 12, 4, 72)}pt`,
        }}
      />
    </div>
  );
}
