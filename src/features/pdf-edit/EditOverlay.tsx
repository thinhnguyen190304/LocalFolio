import type { MouseEvent } from "react";
import { editorFontCss } from "../../lib/editorFonts";
import { hasAnyText } from "../../lib/richText";
import type { TextChunk } from "../../lib/textChunks";
import { LINE_HEIGHT, coverFromChunk, estimateLinesWidth, type Selection, type TextEdit } from "./textEdit";

export type EditOverlayProps = {
  viewSize: { w: number; h: number };
  viewScale: number;
  pageHeightPt: number;
  mode: "edit" | "add";
  pageRotated: boolean;
  chunks: TextChunk[];
  /** Các thay đổi đang hiển thị trên trang hiện tại. */
  pageEdits: TextEdit[];
  hoverKey: string | null;
  selection: Selection;
  onChunkHover: (e: MouseEvent<HTMLDivElement>) => void;
  onChunkLeave: () => void;
  onChunkClick: (e: MouseEvent<HTMLDivElement>) => void;
  onAddClick: (e: MouseEvent<HTMLDivElement>) => void;
  onSelectEdit: (edit: TextEdit) => void;
};

/**
 * Lớp phủ trên ảnh trang PDF (chế độ Sửa chữ / Thêm chữ):
 * - khung sáng dòng đang rê chuột / đang chọn + lớp bắt chuột chọn đoạn chữ (hoặc bấm chèn chữ),
 * - SVG hiển thị các thay đổi (ô che + chữ mới nhiều run) và khung chọn bao trọn ô che lẫn chữ mới.
 */
export function EditOverlay({
  viewSize,
  viewScale,
  pageHeightPt,
  mode,
  pageRotated,
  chunks,
  pageEdits,
  hoverKey,
  selection,
  onChunkHover,
  onChunkLeave,
  onChunkClick,
  onAddClick,
  onSelectEdit,
}: EditOverlayProps) {
  const toDispX = (xPt: number) => xPt * viewScale;
  const toDispY = (yPt: number) => (pageHeightPt - yPt) * viewScale;

  const hovered = hoverKey ? chunks.find((c) => c.key === hoverKey) : null;
  const selectedChunk = selection?.type === "chunk" ? selection.chunk : null;
  const hlStyle = (c: TextChunk) => {
    const cover = coverFromChunk(c, "#ffffff");
    return {
      left: toDispX(cover.x),
      top: toDispY(cover.y + cover.h),
      width: cover.w * viewScale,
      height: cover.h * viewScale,
    };
  };

  return (
    <>
      {/* Lớp tương tác chọn đoạn chữ (chế độ Sửa chữ): nằm dưới các thay đổi đã có để vẫn bấm chọn lại được thay đổi */}
      {mode === "edit" && !pageRotated && (
        <>
          {/* Khung sáng dòng đang rê chuột / đang chọn */}
          {selectedChunk && (
            <div
              data-chunk-highlight="selected"
              className="pointer-events-none absolute rounded-[2px] bg-brand-500/15 ring-2 ring-brand-500"
              style={hlStyle(selectedChunk)}
            />
          )}
          {hovered && hovered.key !== selectedChunk?.key && (
            <div
              data-chunk-highlight="hover"
              className="pointer-events-none absolute rounded-[2px] bg-brand-500/10 ring-1 ring-brand-400"
              style={hlStyle(hovered)}
            />
          )}

          <div
            data-layer="chunk-edit"
            className="absolute inset-0 cursor-text"
            title={
              chunks.length === 0
                ? "Trang này không có lớp chữ để sửa (PDF scan/ảnh) — hãy dùng 'Thêm chữ'"
                : "Rê chuột để thấy dòng sẽ chọn, bấm để sửa dòng đó"
            }
            onMouseMove={onChunkHover}
            onMouseLeave={onChunkLeave}
            onClick={onChunkClick}
          />
        </>
      )}

      {/* Vùng bấm để chèn chữ mới (chế độ Thêm chữ) — nằm dưới các thay đổi đã có để vẫn bấm chọn lại được */}
      {mode === "add" && !pageRotated && (
        <div
          data-layer="chunk-add"
          className="absolute inset-0 cursor-crosshair"
          title="Bấm để chèn chữ mới tại vị trí này"
          onClick={onAddClick}
        />
      )}

      {/* Lớp hiển thị các thay đổi: ô che + chữ mới (SVG, toạ độ hiển thị px) */}
      <svg className="pointer-events-none absolute inset-0" width={viewSize.w} height={viewSize.h} viewBox={`0 0 ${viewSize.w} ${viewSize.h}`}>
        {pageEdits.map((edit) => {
          const isSelected = selection?.type === "edit" && selection.editId === edit.id;
          return (
            <g
              key={edit.id}
              className="pointer-events-auto cursor-pointer"
              onClick={(e) => {
                e.stopPropagation();
                onSelectEdit(edit);
              }}
            >
              {edit.cover && (
                <rect
                  x={toDispX(edit.cover.x)}
                  y={toDispY(edit.cover.y + edit.cover.h)}
                  width={edit.cover.w * viewScale}
                  height={edit.cover.h * viewScale}
                  fill={edit.cover.color}
                  stroke="rgba(51,104,246,0.45)"
                  strokeWidth={1}
                  strokeDasharray="4 3"
                />
              )}
              {edit.text && hasAnyText(edit.text.lines) && (
                <text
                  x={toDispX(edit.text.x)}
                  y={toDispY(edit.text.y)}
                  fontSize={edit.text.size * viewScale}
                  fill={edit.text.color}
                  fontFamily={editorFontCss(edit.text.font ?? "bevietnam")}
                  style={{ whiteSpace: "pre" }}
                >
                  {edit.text.lines.flatMap((line, li) => {
                    const runs = line.runs.length > 0 ? line.runs : [{ text: " ", bold: false, italic: false, size: null }];
                    return runs.map((run, ri) => (
                      <tspan
                        key={`${li}-${ri}`}
                        x={ri === 0 ? toDispX(edit.text!.x) : undefined}
                        dy={ri === 0 ? (li === 0 ? 0 : edit.text!.size * LINE_HEIGHT * viewScale) : 0}
                        fontWeight={run.bold ? 700 : 400}
                        fontStyle={run.italic ? "italic" : "normal"}
                        fontSize={(run.size ?? edit.text!.size) * viewScale}
                      >
                        {run.text.length > 0 ? run.text : " "}
                      </tspan>
                    ));
                  })}
                </text>
              )}
              {isSelected &&
                (() => {
                  // Khung chọn bao trọn CẢ ô che chữ cũ lẫn toàn bộ chữ mới (kể cả phần tràn ra ngoài ô che)
                  const pad = 2.5;
                  let x0 = Infinity;
                  let y0 = Infinity;
                  let x1 = -Infinity;
                  let y1 = -Infinity;
                  if (edit.cover) {
                    x0 = Math.min(x0, edit.cover.x);
                    y0 = Math.min(y0, edit.cover.y);
                    x1 = Math.max(x1, edit.cover.x + edit.cover.w);
                    y1 = Math.max(y1, edit.cover.y + edit.cover.h);
                  }
                  if (edit.text && hasAnyText(edit.text.lines)) {
                    const textLines = edit.text.lines;
                    const estW =
                      edit.textW && edit.textW > 0 ? edit.textW : estimateLinesWidth(textLines, edit.text.size);
                    x0 = Math.min(x0, edit.text.x);
                    y0 = Math.min(y0, edit.text.y - (textLines.length - 1) * edit.text.size * LINE_HEIGHT - edit.text.size * 0.3);
                    x1 = Math.max(x1, edit.text.x + estW);
                    y1 = Math.max(y1, edit.text.y + edit.text.size * 0.95);
                  }
                  if (!Number.isFinite(x0)) return null;
                  return (
                    <rect
                      data-edit-frame="selected"
                      x={toDispX(x0 - pad)}
                      y={toDispY(y1 + pad)}
                      width={(x1 - x0 + pad * 2) * viewScale}
                      height={(y1 - y0 + pad * 2) * viewScale}
                      rx={4}
                      fill="none"
                      stroke="#3368f6"
                      strokeWidth={1.6}
                      pointerEvents="none"
                    />
                  );
                })()}
            </g>
          );
        })}
      </svg>
    </>
  );
}
