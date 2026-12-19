import type { PointerEvent, RefObject } from "react";
import { ChevronLeft, ChevronRight, Loader2, Minus, Plus, ScanLine, X } from "lucide-react";
import { Button } from "../../components/ui/button";
import { Card } from "../../components/ui/card";
import { cn } from "../../lib/utils";
import type { Rect } from "./redactExport";

export type RedactViewerProps = {
  pageIndex: number;
  pageCount: number;
  pageRects: Rect[];
  busy: boolean;
  zoom: number;
  onZoomChange: (updater: (z: number) => number) => void;
  onChangePage: (next: number) => void;
  onClearPage: () => void;
  onDeleteRect: (id: string) => void;
  viewerBoxRef: RefObject<HTMLDivElement | null>;
  canvasRef: RefObject<HTMLCanvasElement | null>;
  viewSize: { w: number; h: number } | null;
  rendering: boolean;
  draft: Rect | null;
  onOverlayPointerDown: (e: PointerEvent<HTMLDivElement>) => void;
  onOverlayPointerMove: (e: PointerEvent<HTMLDivElement>) => void;
  onOverlayPointerUp: (e: PointerEvent<HTMLDivElement>) => void;
  onOverlayPointerCancel: (e: PointerEvent<HTMLDivElement>) => void;
};

/**
 * Khung xem trang PDF cho tính năng Che thông tin: thanh trang/zoom, canvas pdf.js,
 * lớp phủ vẽ khung che (kéo chuột) + các khung đã vẽ (bấm để xóa).
 */
export function RedactViewer({
  pageIndex,
  pageCount,
  pageRects,
  busy,
  zoom,
  onZoomChange,
  onChangePage,
  onClearPage,
  onDeleteRect,
  viewerBoxRef,
  canvasRef,
  viewSize,
  rendering,
  draft,
  onOverlayPointerDown,
  onOverlayPointerMove,
  onOverlayPointerUp,
  onOverlayPointerCancel,
}: RedactViewerProps) {
  return (
    <Card className="min-w-0 overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-2.5">
        <div className="flex items-center gap-1.5">
          <Button variant="outline" size="icon-sm" onClick={() => onChangePage(pageIndex - 1)} disabled={pageIndex <= 0 || busy} title="Trang trước">
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <span className="min-w-[104px] text-center text-sm font-medium tabular-nums text-slate-700">
            Trang {pageIndex + 1} / {pageCount}
          </span>
          <Button variant="outline" size="icon-sm" onClick={() => onChangePage(pageIndex + 1)} disabled={pageIndex >= pageCount - 1 || busy} title="Trang sau">
            <ChevronRight className="h-4 w-4" />
          </Button>
          {pageRects.length > 0 && (
            <span className="ml-1 rounded-full bg-rose-50 px-2 py-0.5 text-[11px] font-medium text-rose-700 ring-1 ring-rose-200">
              {pageRects.length} khung che
            </span>
          )}
        </div>
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="icon-sm" onClick={() => onZoomChange((z) => Math.max(0.6, Math.round((z - 0.25) * 100) / 100))} disabled={zoom <= 0.6} title="Thu nhỏ">
            <Minus className="h-3.5 w-3.5" />
          </Button>
          <button
            type="button"
            onClick={() => onZoomChange(() => 1)}
            className="min-w-[56px] cursor-pointer rounded-md px-1.5 py-1 text-xs font-medium tabular-nums text-slate-600 hover:bg-slate-100"
            title="Vừa khung"
          >
            {Math.round(zoom * 100)}%
          </button>
          <Button variant="ghost" size="icon-sm" onClick={() => onZoomChange((z) => Math.min(2.5, Math.round((z + 0.25) * 100) / 100))} disabled={zoom >= 2.5} title="Phóng to">
            <Plus className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>

      <div ref={viewerBoxRef} className="thin-scroll max-h-[calc(100vh-330px)] min-h-[420px] overflow-auto bg-slate-200/60 p-4">
        <div className="mx-auto flex w-full justify-center">
          <div className="relative inline-block leading-none" style={viewSize ? { width: viewSize.w, height: viewSize.h } : undefined}>
            <canvas ref={canvasRef} className="block rounded-[2px] bg-white shadow-md" style={viewSize ? { width: viewSize.w, height: viewSize.h } : undefined} />

            {viewSize && (
              <div
                className={cn("absolute inset-0 touch-none", busy ? "cursor-not-allowed" : "cursor-crosshair")}
                onPointerDown={onOverlayPointerDown}
                onPointerMove={onOverlayPointerMove}
                onPointerUp={onOverlayPointerUp}
                onPointerCancel={onOverlayPointerCancel}
                title="Kéo chuột để vẽ khung che"
              >
                {pageRects.map((r) => (
                  <div
                    key={r.id}
                    role="button"
                    tabIndex={0}
                    title="Bấm để xóa khung che"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteRect(r.id);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === "Delete" || e.key === "Backspace") onDeleteRect(r.id);
                    }}
                    className="group absolute cursor-pointer bg-black ring-1 ring-rose-400/80 transition-shadow hover:ring-2 hover:ring-rose-500"
                    style={{ left: `${r.x * 100}%`, top: `${r.y * 100}%`, width: `${r.w * 100}%`, height: `${r.h * 100}%` }}
                  >
                    <span className="absolute -right-2 -top-2 hidden h-5 w-5 items-center justify-center rounded-full bg-rose-600 text-white shadow group-hover:flex">
                      <X className="h-3 w-3" />
                    </span>
                  </div>
                ))}
                {draft && (
                  <div
                    className="pointer-events-none absolute border border-rose-500 bg-black/75"
                    style={{ left: `${draft.x * 100}%`, top: `${draft.y * 100}%`, width: `${draft.w * 100}%`, height: `${draft.h * 100}%` }}
                  />
                )}
              </div>
            )}

            {rendering && (
              <div className="absolute inset-0 flex items-center justify-center rounded-[2px] bg-white/70">
                <Loader2 className="h-6 w-6 animate-spin text-brand-600" />
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 px-4 py-2.5 text-xs text-slate-500">
        <span className="flex items-center gap-1.5">
          <ScanLine className="h-3.5 w-3.5 text-brand-600" />
          Kéo chuột trên trang để vẽ khung đen · bấm vào khung để xóa
        </span>
        {pageRects.length > 0 && (
          <button
            type="button"
            onClick={onClearPage}
            disabled={busy}
            className="cursor-pointer font-medium text-rose-600 hover:underline disabled:cursor-not-allowed disabled:opacity-50"
          >
            Xóa khung trang này
          </button>
        )}
      </div>
    </Card>
  );
}
