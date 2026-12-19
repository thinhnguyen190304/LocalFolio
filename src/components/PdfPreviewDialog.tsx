import { useEffect, useRef, useState } from "react";
import type { PDFDocumentProxy, RenderTask } from "pdfjs-dist";
import { ChevronLeft, ChevronRight, Loader2 } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "./ui/dialog";
import { Button } from "./ui/button";
import { ErrorBox } from "./ui/error-box";
import { openPdf, destroyPdfDoc } from "../lib/pdfjs";
import { pdfErrorInfo, type ErrorInfo } from "../lib/errors";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  data: Uint8Array | null;
  title?: string;
  description?: string;
};

/** Modal xem thử chính file PDF vừa xuất (render bằng pdf.js, chỉ đọc — không sửa gì). */
export function PdfPreviewDialog({
  open,
  onOpenChange,
  data,
  title = "Xem thử file PDF xuất",
  description,
}: Props) {
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null);
  const [pageNumber, setPageNumber] = useState(1);
  const [pageCount, setPageCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [rendering, setRendering] = useState(false);
  const [error, setError] = useState<ErrorInfo | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);

  // Mở tài liệu khi dialog mở
  useEffect(() => {
    if (!open || !data) return;
    let cancelled = false;
    let loaded: PDFDocumentProxy | null = null;
    setLoading(true);
    setError(null);
    setDoc(null);
    setPageNumber(1);
    setPageCount(0);

    openPdf(data)
      .then(({ doc: pdf }) => {
        if (cancelled) {
          destroyPdfDoc(pdf);
          return;
        }
        loaded = pdf;
        setPageCount(pdf.numPages);
        setDoc(pdf);
      })
      .catch((e) => {
        if (!cancelled) setError(pdfErrorInfo(e));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
      if (loaded) destroyPdfDoc(loaded);
    };
  }, [open, data]);

  // Render trang hiện tại
  useEffect(() => {
    if (!doc || !open) return;
    let cancelled = false;
    let task: RenderTask | null = null;
    setRendering(true);

    (async () => {
      try {
        const page = await doc.getPage(pageNumber);
        if (cancelled) return;
        const canvas = canvasRef.current;
        const wrap = wrapRef.current;
        if (!canvas || !wrap) return;
        const base = page.getViewport({ scale: 1 });
        const maxW = Math.max(360, wrap.clientWidth || 760);
        const maxH = Math.max(300, window.innerHeight * 0.58);
        const scale = Math.min(maxW / base.width, maxH / base.height);
        const viewport = page.getViewport({ scale });
        canvas.width = Math.max(1, Math.floor(viewport.width));
        canvas.height = Math.max(1, Math.floor(viewport.height));
        task = page.render({ canvas, viewport, background: "#ffffff" });
        await task.promise;
      } catch (e) {
        if (!cancelled) {
          const info = pdfErrorInfo(e);
          if (info.code !== "CANCELLED") setError(info);
        }
      } finally {
        if (!cancelled) setRendering(false);
      }
    })();

    return () => {
      cancelled = true;
      try {
        task?.cancel();
      } catch {
        // bỏ qua
      }
    };
  }, [doc, pageNumber, open]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description && <DialogDescription>{description}</DialogDescription>}
        </DialogHeader>

        <div className="thin-scroll min-h-[280px] flex-1 overflow-auto bg-slate-100/70 px-6 py-5">
          {error && <ErrorBox info={error} />}

          {!error && loading && (
            <div className="flex h-[320px] items-center justify-center gap-2 text-sm text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin" /> Đang mở file PDF…
            </div>
          )}

          <div ref={wrapRef} className={loading || error ? "hidden" : "flex justify-center"}>
            <div className="relative">
              <canvas
                ref={canvasRef}
                className="block max-w-full rounded-md border border-slate-200 bg-white shadow-md"
              />
              {rendering && (
                <div className="absolute inset-0 flex items-center justify-center rounded-md bg-white/60">
                  <Loader2 className="h-5 w-5 animate-spin text-brand-600" />
                </div>
              )}
            </div>
          </div>
        </div>

        {pageCount > 1 && (
          <div className="flex items-center justify-center gap-3 border-t border-slate-100 px-6 py-3">
            <Button
              variant="outline"
              size="sm"
              disabled={pageNumber <= 1}
              onClick={() => setPageNumber((p) => Math.max(1, p - 1))}
            >
              <ChevronLeft className="h-4 w-4" /> Trang trước
            </Button>
            <span className="min-w-[92px] text-center text-sm text-slate-600">
              Trang {pageNumber} / {pageCount}
            </span>
            <Button
              variant="outline"
              size="sm"
              disabled={pageNumber >= pageCount}
              onClick={() => setPageNumber((p) => Math.min(pageCount, p + 1))}
            >
              Trang sau <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
