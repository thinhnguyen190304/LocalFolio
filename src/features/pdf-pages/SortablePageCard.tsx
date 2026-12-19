import type { PDFDocumentProxy } from "pdfjs-dist";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Loader2, RotateCcw, RotateCw, Trash2 } from "lucide-react";
import { cn } from "../../lib/utils";
import { PageThumb } from "./PageThumb";
import type { PageItem } from "./pdfPagesModel";

/** Thẻ 1 trang trong lưới: kéo để đổi thứ tự (@dnd-kit) + nút xoay trái/phải + xóa trang. */
export function SortablePageCard({
  item,
  index,
  doc,
  onRotate,
  onDelete,
  disabled,
}: {
  item: PageItem;
  index: number;
  doc: PDFDocumentProxy | undefined;
  onRotate: (key: string, delta: number) => void;
  onDelete: (key: string) => void;
  disabled: boolean;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: item.key,
    disabled,
  });
  const style = { transform: CSS.Transform.toString(transform), transition };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={cn(
        "group relative rounded-xl border border-slate-200 bg-white p-2 shadow-[0_1px_2px_rgba(15,23,42,0.05)] transition-shadow",
        isDragging && "z-20 opacity-90 shadow-xl ring-2 ring-brand-400",
      )}
    >
      <div
        {...attributes}
        {...listeners}
        className="cursor-grab touch-none select-none active:cursor-grabbing"
        title="Kéo để đổi thứ tự"
      >
        {doc ? (
          <PageThumb doc={doc} pageIndex={item.pageIndex} rotation={item.userRotation} />
        ) : (
          <div className="flex h-[150px] items-center justify-center rounded-lg bg-slate-100">
            <Loader2 className="h-4 w-4 animate-spin text-slate-400" />
          </div>
        )}
      </div>

      <div className="mt-1.5 flex items-center justify-between gap-1 px-0.5">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold text-slate-700">Trang {index + 1}</p>
          <p className="truncate text-[10px] text-slate-400" title={item.sourceName}>
            {item.sourceName}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-0.5">
          <button
            type="button"
            title="Xoay trái 90°"
            disabled={disabled}
            onClick={() => onRotate(item.key, -90)}
            className="cursor-pointer rounded-md p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            title="Xoay phải 90°"
            disabled={disabled}
            onClick={() => onRotate(item.key, 90)}
            className="cursor-pointer rounded-md p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <RotateCw className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            title="Xóa trang"
            disabled={disabled}
            onClick={() => onDelete(item.key)}
            className="cursor-pointer rounded-md p-1.5 text-slate-500 transition-colors hover:bg-rose-50 hover:text-rose-600 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
