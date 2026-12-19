import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { EyeOff, FilePlus2, Loader2, X } from "lucide-react";
import { PageHeader } from "../../components/PageHeader";
import { OutputCard } from "../../components/OutputCard";
import { PdfPreviewDialog } from "../../components/PdfPreviewDialog";
import { Button } from "../../components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../../components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../../components/ui/dialog";
import { ErrorBox } from "../../components/ui/error-box";
import { Progress } from "../../components/ui/progress";
import { useToast } from "../../components/ui/toast";
import { useTauriDragDrop } from "../../lib/dragDrop";
import { pdfErrorInfo, toErrorInfo, type ErrorInfo } from "../../lib/errors";
import { useElementWidth } from "../../lib/hooks/useElementWidth";
import { pickFiles } from "../../lib/ipc";
import { baseName, extOf } from "../../lib/names";
import { exportPdf, type ExportResult } from "../../lib/pdf/pdfExport";
import { openLocalPdf } from "../../lib/pdf/pdfFile";
import { renderPdfPageToViewer } from "../../lib/pdf/pdfViewer";
import { destroyPdfDoc } from "../../lib/pdfjs";
import { clamp, cn, formatBytes } from "../../lib/utils";
import {
  REDACT_DPI_OPTIONS,
  REDACT_WARN_BYTES,
  REDACT_WARN_PAGES,
  buildRedactedPdf,
  type Dpi,
  type Rect,
  type RectsByPage,
} from "./redactExport";
import { RedactViewer } from "./RedactViewer";

/**
 * TN3 — Che thông tin nhạy cảm (redaction thật).
 * Phần dựng PDF raster + hằng số nằm ở `redactExport.ts`; khung xem + vẽ khung che ở `RedactViewer.tsx`.
 */
export function RedactPage({ active }: { active: boolean }) {
  const { toast } = useToast();

  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null);
  const [filePath, setFilePath] = useState("");
  const [fileName, setFileName] = useState("");
  const [fileSize, setFileSize] = useState(0);
  const [pageCount, setPageCount] = useState(0);
  const [opening, setOpening] = useState<string | null>(null);

  const [pageIndex, setPageIndex] = useState(0);
  const [rects, setRects] = useState<RectsByPage>({});
  const [zoom, setZoom] = useState(1);
  const [dpi, setDpi] = useState<Dpi>(200);

  const [rendering, setRendering] = useState(false);
  const [viewSize, setViewSize] = useState<{ w: number; h: number } | null>(null);
  const [draft, setDraft] = useState<Rect | null>(null);
  const startRef = useRef<{ x: number; y: number } | null>(null);
  const rectCounter = useRef(0);

  const [error, setError] = useState<ErrorInfo | null>(null);
  const [busy, setBusy] = useState<{ done: number; total: number; cancelling: boolean } | null>(null);
  const cancelRef = useRef(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [result, setResult] = useState<ExportResult | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);

  const viewerBoxRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const docRef = useRef<PDFDocumentProxy | null>(null);
  docRef.current = doc;
  const containerW = useElementWidth(viewerBoxRef, doc);

  useEffect(() => {
    return () => {
      const d = docRef.current;
      if (d) destroyPdfDoc(d);
    };
  }, []);

  /* ------------------------------- Mở file PDF ------------------------------- */

  const openFile = useCallback(
    async (path: string) => {
      if (extOf(path) !== "pdf") {
        toast({ variant: "error", title: "Chỉ nhận file PDF", description: "Hãy chọn hoặc thả file có đuôi .pdf." });
        return;
      }
      setError(null);
      setResult(null);
      setOpening(baseName(path));
      try {
        const { doc: next, stat } = await openLocalPdf(path);
        const prev = docRef.current;
        if (prev) destroyPdfDoc(prev);
        setDoc(next);
        setFilePath(path);
        setFileName(baseName(path));
        setFileSize(stat.size);
        setPageCount(next.numPages);
        setPageIndex(0);
        setRects({});
        setZoom(1);
        setViewSize(null);
        setDraft(null);
      } catch (e) {
        setError(toErrorInfo(e));
      } finally {
        setOpening(null);
      }
    },
    [toast],
  );

  const handleDrop = useCallback(
    (paths: string[]) => {
      const pdf = paths.find((p) => extOf(p) === "pdf");
      if (!pdf) {
        toast({ variant: "error", title: "Chỉ nhận file PDF", description: "Hãy thả 1 file .pdf cần che thông tin." });
        return;
      }
      void openFile(pdf);
    },
    [openFile, toast],
  );
  const isDragging = useTauriDragDrop(active, handleDrop);

  const pickPdf = async () => {
    const paths = await pickFiles({
      title: "Chọn file PDF cần che thông tin",
      filters: [{ name: "PDF", extensions: ["pdf"] }],
    });
    if (paths[0]) await openFile(paths[0]);
  };

  /* ----------------------------- Render trang PDF ---------------------------- */

  useEffect(() => {
    if (!doc) return;
    const ac = new AbortController();
    setRendering(true);
    setViewSize(null);
    setDraft(null);
    startRef.current = null;

    (async () => {
      try {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const info = await renderPdfPageToViewer({ doc, pageIndex, canvas, containerW, zoom, signal: ac.signal });
        if (!info || ac.signal.aborted) return;
        setViewSize({ w: info.width, h: info.height });
        info.page.cleanup();
      } catch (e) {
        if (!ac.signal.aborted) {
          const err = pdfErrorInfo(e);
          if (err.code !== "CANCELLED") setError(err);
        }
      } finally {
        if (!ac.signal.aborted) setRendering(false);
      }
    })();

    return () => ac.abort();
  }, [doc, pageIndex, zoom, containerW]);

  /* ------------------------------ Vẽ khung che ------------------------------ */

  const pageRects = useMemo(() => rects[pageIndex] ?? [], [rects, pageIndex]);
  const totalRects = useMemo(() => Object.values(rects).reduce((sum, list) => sum + list.length, 0), [rects]);

  const normPoint = (e: React.PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return {
      x: clamp((e.clientX - r.left) / Math.max(1, r.width), 0, 1),
      y: clamp((e.clientY - r.top) / Math.max(1, r.height), 0, 1),
    };
  };

  const onOverlayPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (busy || e.button !== 0) return;
    const p = normPoint(e);
    startRef.current = p;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // bỏ qua
    }
    setDraft({ id: "draft", x: p.x, y: p.y, w: 0, h: 0 });
  };

  const onOverlayPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const s = startRef.current;
    if (!s) return;
    const p = normPoint(e);
    setDraft({ id: "draft", x: Math.min(s.x, p.x), y: Math.min(s.y, p.y), w: Math.abs(p.x - s.x), h: Math.abs(p.y - s.y) });
  };

  const finishDrawing = (e: React.PointerEvent<HTMLDivElement>, commit: boolean) => {
    const s = startRef.current;
    if (!s) return;
    startRef.current = null;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // bỏ qua
    }
    setDraft(null);
    if (!commit) return;
    const p = normPoint(e);
    const x = Math.min(s.x, p.x);
    const y = Math.min(s.y, p.y);
    const w = Math.abs(p.x - s.x);
    const h = Math.abs(p.y - s.y);
    if (w < 0.008 || h < 0.008) return;
    rectCounter.current += 1;
    const id = `r${rectCounter.current}`;
    setRects((prev) => ({ ...prev, [pageIndex]: [...(prev[pageIndex] ?? []), { id, x, y, w, h }] }));
  };

  const deleteRect = (id: string) => {
    if (busy) return;
    setRects((prev) => ({ ...prev, [pageIndex]: (prev[pageIndex] ?? []).filter((r) => r.id !== id) }));
  };

  const clearPageRects = () => {
    if (busy) return;
    setRects((prev) => ({ ...prev, [pageIndex]: [] }));
  };

  /* -------------------------------- Xuất PDF -------------------------------- */

  const largeDoc = pageCount > REDACT_WARN_PAGES || fileSize > REDACT_WARN_BYTES;

  const startExport = async () => {
    setConfirmOpen(false);
    if (!doc) return;
    setError(null);
    setResult(null);
    cancelRef.current = false;
    try {
      const res = await exportPdf({
        dialogTitle: "Lưu PDF đã che thông tin",
        sourcePath: filePath,
        suffix: "_da-che",
        onStart: () => setBusy({ done: 0, total: pageCount, cancelling: false }),
        onProgress: (done, total) => setBusy((prev) => (prev ? { ...prev, done, total } : prev)),
        build: async (report) => {
          const bytes = await buildRedactedPdf({
            doc,
            pageCount,
            rects,
            dpi,
            isCancelled: () => cancelRef.current,
            onProgress: report,
          });
          if (!bytes) {
            toast({ variant: "info", title: "Đã hủy xuất file", description: "Không có file nào được ghi ra đĩa." });
            return null;
          }
          return { bytes, meta: `${pageCount} trang · ${dpi} DPI · ${formatBytes(bytes.length)}` };
        },
      });
      if (!res) return;
      setResult(res);
      toast({ variant: "success", title: "Đã xuất PDF đã che", description: baseName(res.path) });
    } catch (e) {
      setError(toErrorInfo(e));
    } finally {
      setBusy(null);
    }
  };

  const requestExport = () => {
    if (!doc || pageCount === 0 || totalRects === 0) return;
    if (largeDoc) setConfirmOpen(true);
    else void startExport();
  };

  const cancelExport = () => {
    cancelRef.current = true;
    setBusy((prev) => (prev ? { ...prev, cancelling: true } : prev));
  };

  const changePage = (next: number) => {
    if (busy) return;
    setPageIndex(Math.max(0, Math.min(pageCount - 1, next)));
  };

  /* ---------------------------------- UI ---------------------------------- */

  const busyPct = busy && busy.total > 0 ? (busy.done / busy.total) * 100 : 0;

  return (
    <div className="mx-auto max-w-6xl px-8 py-7">
      <PageHeader
        icon={EyeOff}
        title="Che thông tin nhạy cảm"
        description="Vẽ khung đen lên số tài khoản, số giấy tờ, địa chỉ… rồi xuất PDF mới. Toàn bộ trang được chuyển thành ảnh nên chữ bên dưới khung che bị xóa hẳn — không thể bôi đen copy."
        actions={
          doc ? (
            <Button variant="outline" onClick={pickPdf} disabled={busy !== null || opening !== null}>
              <FilePlus2 className="h-4 w-4" /> Đổi file khác
            </Button>
          ) : undefined
        }
      />

      {error && <ErrorBox info={error} onDismiss={() => setError(null)} className="mb-4" />}

      {opening && (
        <div className="mb-4 flex items-center gap-2 rounded-xl border border-brand-100 bg-brand-50 px-4 py-3 text-sm text-brand-800">
          <Loader2 className="h-4 w-4 animate-spin" /> Đang mở "{opening}"…
        </div>
      )}

      {!doc && !opening && (
        <>
          <button
            type="button"
            onClick={pickPdf}
            className={cn(
              "flex min-h-[380px] w-full cursor-pointer flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-slate-300 bg-white/70 text-slate-500 transition-colors hover:border-brand-400 hover:bg-brand-50/40 hover:text-brand-700",
              isDragging && "border-brand-500 bg-brand-50 text-brand-700",
            )}
          >
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-50 text-brand-600">
              <EyeOff className="h-7 w-7" />
            </div>
            <div className="text-center">
              <p className="text-base font-medium text-slate-700">Kéo file PDF vào đây hoặc bấm để chọn</p>
              <p className="mt-1 text-sm text-slate-400">File được xử lý hoàn toàn trên máy, không gửi đi đâu</p>
            </div>
          </button>
          <div className="mt-5 grid gap-3 sm:grid-cols-3">
            {[
              { n: "1", t: "Chọn file PDF", d: "Hợp đồng, sao kê, hồ sơ… có chữ cần che." },
              { n: "2", t: "Kéo chuột vẽ khung che", d: "Khung đen phủ lên số tài khoản, số giấy tờ, địa chỉ. Bấm vào khung để xóa." },
              { n: "3", t: "Xuất PDF mới", d: "Trang được chuyển thành ảnh, chữ bên dưới khung che bị xóa vĩnh viễn." },
            ].map((s) => (
              <div key={s.n} className="rounded-2xl border border-slate-200/80 bg-white p-4">
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-brand-600 text-xs font-semibold text-white">
                  {s.n}
                </span>
                <p className="mt-2 text-sm font-medium text-slate-800">{s.t}</p>
                <p className="mt-1 text-xs leading-relaxed text-slate-500">{s.d}</p>
              </div>
            ))}
          </div>
        </>
      )}

      {doc && (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px] xl:grid-cols-[minmax(0,1fr)_340px]">
          {/* Cột trái: viewer */}
          <RedactViewer
            pageIndex={pageIndex}
            pageCount={pageCount}
            pageRects={pageRects}
            busy={busy !== null}
            zoom={zoom}
            onZoomChange={setZoom}
            onChangePage={changePage}
            onClearPage={clearPageRects}
            onDeleteRect={deleteRect}
            viewerBoxRef={viewerBoxRef}
            canvasRef={canvasRef}
            viewSize={viewSize}
            rendering={rendering}
            draft={draft}
            onOverlayPointerDown={onOverlayPointerDown}
            onOverlayPointerMove={onOverlayPointerMove}
            onOverlayPointerUp={(e) => finishDrawing(e, true)}
            onOverlayPointerCancel={(e) => finishDrawing(e, false)}
          />

          {/* Cột phải: thông tin + xuất */}
          <div className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle>File đang xử lý</CardTitle>
              </CardHeader>
              <CardContent className="space-y-1.5 pt-2 text-sm">
                <p className="break-all font-medium text-slate-800">{fileName}</p>
                <p className="text-xs text-slate-500">
                  {pageCount} trang · {formatBytes(fileSize)} · {totalRects} khung che trên {Object.values(rects).filter((l) => l.length > 0).length} trang
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Chất lượng ảnh xuất</CardTitle>
                <CardDescription>Toàn bộ trang được chuyển thành ảnh JPEG để xóa hẳn chữ bên dưới khung che.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4 pt-3">
                <div className="grid grid-cols-3 gap-1.5">
                  {REDACT_DPI_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      disabled={busy !== null}
                      onClick={() => setDpi(opt.value)}
                      className={cn(
                        "cursor-pointer rounded-xl border px-2 py-2 text-center transition-colors disabled:cursor-not-allowed disabled:opacity-60",
                        dpi === opt.value
                          ? "border-brand-500 bg-brand-50 ring-1 ring-brand-500"
                          : "border-slate-200 bg-white hover:border-slate-300",
                      )}
                    >
                      <p className="text-xs font-semibold text-slate-800">{opt.label}</p>
                      <p className="mt-0.5 text-[10px] text-slate-500">{opt.hint}</p>
                    </button>
                  ))}
                </div>

                {busy && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs text-slate-600">
                      <span className="font-medium">{busy.cancelling ? "Đang hủy…" : "Đang chuyển trang thành ảnh…"}</span>
                      <span className="tabular-nums">
                        {busy.done}/{busy.total}
                      </span>
                    </div>
                    <Progress value={busyPct} />
                  </div>
                )}

                {busy ? (
                  <Button variant="outline" className="w-full" onClick={cancelExport} disabled={busy.cancelling}>
                    <X className="h-4 w-4" /> {busy.cancelling ? "Đang hủy…" : "Hủy"}
                  </Button>
                ) : (
                  <Button className="h-11 w-full text-[15px]" onClick={requestExport} disabled={totalRects === 0}>
                    <EyeOff className="h-4 w-4" /> Xuất PDF đã che ({pageCount} trang)
                  </Button>
                )}

                {totalRects === 0 && !busy && (
                  <p className="text-[11px] leading-relaxed text-slate-500">
                    Kéo chuột trên trang để vẽ ít nhất 1 khung che, sau đó bấm Xuất PDF.
                  </p>
                )}

                {largeDoc && !busy && (
                  <p className="text-[11px] leading-relaxed text-amber-700">
                    Tài liệu {pageCount} trang / {formatBytes(fileSize)}: sẽ hỏi xác nhận trước khi xuất vì toàn bộ trang phải chuyển thành ảnh.
                  </p>
                )}
                <p className="text-[11px] leading-relaxed text-slate-400">
                  File gốc không bị thay đổi và vẫn còn trên máy — hãy tự xóa file gốc sau khi kiểm tra bản đã che.
                </p>
              </CardContent>
            </Card>

            {result && (
              <OutputCard
                path={result.path}
                meta={`PDF · ${result.meta}`}
                note="File gốc chưa bị xóa. Hãy mở xem lại để chắc chắn mọi thông tin cần che đã được phủ kín."
                onPreview={() => setPreviewOpen(true)}
              />
            )}
          </div>
        </div>
      )}

      {/* Hộp thoại cảnh báo tài liệu lớn */}
      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Tài liệu khá lớn — xuất toàn bộ thành ảnh?</DialogTitle>
            <DialogDescription>
              File có <b>{pageCount} trang</b> ({formatBytes(fileSize)}). Để chắc chắn không sót dữ liệu ẩn (metadata, form, attachment),
              toàn bộ tài liệu sẽ được chuyển thành ảnh ở {dpi} DPI rồi ghép thành PDF mới.
            </DialogDescription>
          </DialogHeader>
          <div className="px-6 pb-1 text-sm text-slate-600">
            <ul className="list-disc space-y-1 pl-5 text-[13px] leading-relaxed">
              <li>File xuất ra sẽ nặng hơn và không còn bôi đen / tìm kiếm chữ được.</li>
              <li>Thời gian xử lý có thể vài chục giây đến vài phút; có thanh tiến trình và nút Hủy.</li>
              <li>Muốn nhẹ hơn, hãy chọn 150 DPI ở cột bên phải.</li>
            </ul>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmOpen(false)}>
              Hủy
            </Button>
            <Button onClick={() => void startExport()}>Tiếp tục xuất</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <PdfPreviewDialog
        open={previewOpen}
        onOpenChange={setPreviewOpen}
        data={result?.bytes ?? null}
        description="File PDF đã che — kiểm tra mọi thông tin nhạy cảm đã được phủ kín và chữ vẫn đọc rõ trước khi gửi đi."
      />
    </div>
  );
}
