import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Eraser,
  FilePenLine,
  FilePlus2,
  Loader2,
  Minus,
  MousePointerClick,
  Plus,
  Type,
} from "lucide-react";
import { PageHeader } from "../../components/PageHeader";
import { OutputCard } from "../../components/OutputCard";
import { PdfPreviewDialog } from "../../components/PdfPreviewDialog";
import { Button } from "../../components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../../components/ui/card";
import { ErrorBox } from "../../components/ui/error-box";
import { Progress } from "../../components/ui/progress";
import { useToast } from "../../components/ui/toast";
import { useTauriDragDrop } from "../../lib/dragDrop";
import { EDITOR_FONTS, type EditorFontId } from "../../lib/editorFonts";
import { pdfErrorInfo, toErrorInfo, type ErrorInfo } from "../../lib/errors";
import { useElementWidth } from "../../lib/hooks/useElementWidth";
import { pickFiles } from "../../lib/ipc";
import { baseName, extOf, stemOf } from "../../lib/names";
import { exportPdf, type ExportResult } from "../../lib/pdf/pdfExport";
import { openLocalPdf, readVerifiedSource } from "../../lib/pdf/pdfFile";
import { renderPdfPageToViewer } from "../../lib/pdf/pdfViewer";
import { destroyPdfDoc } from "../../lib/pdfjs";
import { hasAnyText, makeRun, setAllSize } from "../../lib/richText";
import { nearestChunk, type TextChunk } from "../../lib/textChunks";
import { cn, formatBytes } from "../../lib/utils";
import { EditOverlay } from "./EditOverlay";
import { extractChunks } from "./extractChunks";
import { buildEditedPdf } from "./pdfEditExport";
import { RichTextEditor } from "./RichTextEditor";
import {
  DEFAULT_COVER_COLOR,
  DEFAULT_TEXT_COLOR,
  applyTextToEdit,
  clampFontSize,
  createAddEdit,
  createChunkEdit,
  measureLinesWidth,
  scaleFontSizes,
  type Selection,
  type TextEdit,
} from "./textEdit";
import { useRichEditor } from "./useRichEditor";

/**
 * TN5 — Sửa chữ PDF.
 * Trang này chỉ lo điều phối giao diện & trạng thái; phần nghiệp vụ nằm ở các module cùng thư mục:
 * - `textEdit.ts`      : mô hình thay đổi chữ + factory (replace / delete / add) + đo & thu cỡ chữ
 * - `extractChunks.ts` : bóc chữ từ pdf.js thành từng dòng liền mạch
 * - `pdfEditExport.ts` : vẽ các thay đổi lên PDF gốc bằng pdf-lib
 * - `useRichEditor.ts` : logic ô soạn thảo WYSIWYG kiểu Word (contenteditable)
 * - `EditOverlay.tsx` / `RichTextEditor.tsx`: phần hiển thị (presentational)
 */
export function PdfEditPage({ active }: { active: boolean }) {
  const { toast } = useToast();

  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null);
  const [filePath, setFilePath] = useState("");
  const [fileName, setFileName] = useState("");
  const [fileSize, setFileSize] = useState(0);
  const [fileMtime, setFileMtime] = useState(0);
  const [pageCount, setPageCount] = useState(0);
  const [opening, setOpening] = useState<string | null>(null);

  const [pageIndex, setPageIndex] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [mode, setMode] = useState<"edit" | "add">("edit");
  const [chunks, setChunks] = useState<TextChunk[]>([]);
  const [hoverKey, setHoverKey] = useState<string | null>(null);
  const [pageRotated, setPageRotated] = useState(false);
  const [pageRotation, setPageRotation] = useState(0);

  const [edits, setEdits] = useState<TextEdit[]>([]);
  const [selection, setSelection] = useState<Selection>(null);
  const [fontSize, setFontSize] = useState(12);
  const [fontFamily, setFontFamily] = useState<EditorFontId>("bevietnam");
  // Mặc định TẮT: chữ mới giữ đúng cỡ chữ của dòng gốc; chỉ tự thu khi người dùng tự tick ô "Tự thu cỡ chữ"
  const [autoFit, setAutoFit] = useState(false);
  const [color, setColor] = useState(DEFAULT_TEXT_COLOR);
  const [coverColor, setCoverColor] = useState(DEFAULT_COVER_COLOR);

  const [rendering, setRendering] = useState(false);
  const [viewSize, setViewSize] = useState<{ w: number; h: number } | null>(null);
  const [viewScale, setViewScale] = useState(1);
  const [pageHeightPt, setPageHeightPt] = useState(842);

  const [error, setError] = useState<ErrorInfo | null>(null);
  const [busy, setBusy] = useState<{ done: number; total: number } | null>(null);
  const [result, setResult] = useState<ExportResult | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);

  const editCounter = useRef(0);
  const viewerBoxRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const editorRef = useRef<HTMLDivElement>(null);
  const docRef = useRef<PDFDocumentProxy | null>(null);
  docRef.current = doc;

  /** Ô soạn thảo WYSIWYG: đọc/ghi run + trạng thái B/I + định dạng vùng chọn. */
  const editor = useRichEditor({ editorRef, resetKey: selection, disabled: busy !== null });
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
        setFileMtime(stat.mtimeMs);
        setPageCount(next.numPages);
        setPageIndex(0);
        setZoom(1);
        setMode("edit");
        setViewSize(null);
        setChunks([]);
        setEdits([]);
        setSelection(null);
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
        toast({ variant: "error", title: "Chỉ nhận file PDF", description: "Hãy thả 1 file .pdf cần sửa chữ." });
        return;
      }
      void openFile(pdf);
    },
    [openFile, toast],
  );
  const isDragging = useTauriDragDrop(active, handleDrop);

  const pickPdf = async () => {
    const paths = await pickFiles({
      title: "Chọn file PDF cần sửa chữ",
      filters: [{ name: "PDF", extensions: ["pdf"] }],
    });
    if (paths[0]) await openFile(paths[0]);
  };

  useEffect(() => {
    setSelection(null);
    setHoverKey(null);
  }, [pageIndex, doc]);

  /* ----------------------------- Render trang PDF ---------------------------- */

  useEffect(() => {
    if (!doc) return;
    const ac = new AbortController();
    setRendering(true);
    setViewSize(null);
    setChunks([]);
    setHoverKey(null);

    (async () => {
      try {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const info = await renderPdfPageToViewer({ doc, pageIndex, canvas, containerW, zoom, signal: ac.signal });
        if (!info || ac.signal.aborted) return;
        setPageRotation(info.rotation);
        setPageRotated(info.rotation !== 0);
        setPageHeightPt(info.baseHeight);

        // Bóc chữ SAU khi render xong để pdf.js đã nạp xong thông tin font (tên font, serif/mono/bold)
        // phục vụ nhận diện phông chữ gốc. Chỉ hỗ trợ sửa chữ trên trang không xoay.
        if (info.rotation === 0) {
          const cs = await extractChunks(info.page, pageIndex);
          if (ac.signal.aborted) return;
          setChunks(cs);
        }

        setViewScale(info.scale);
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

  /* -------------------------------- Thao tác -------------------------------- */

  const pageEdits = useMemo(() => edits.filter((e) => e.pageIndex === pageIndex), [edits, pageIndex]);
  const editedPages = useMemo(() => new Set(edits.map((e) => e.pageIndex)).size, [edits]);
  const selectedEdit = selection?.type === "edit" ? (edits.find((e) => e.id === selection.editId) ?? null) : null;

  const fillFormFromEdit = (edit: TextEdit, fallbackSize = 12) => {
    setFontSize(edit.text?.size ?? fallbackSize);
    setFontFamily(edit.text?.font ?? "bevietnam");
    setColor(edit.text?.color ?? DEFAULT_TEXT_COLOR);
    setCoverColor(edit.cover?.color ?? DEFAULT_COVER_COLOR);
    editor.loadLines(edit.text?.lines ?? [{ runs: [] }]);
    // Đang sửa một thay đổi đã tạo: cỡ chữ hiện tại là do người dùng quyết định, không tự thu lại
    setAutoFit(false);
  };

  const selectChunk = (chunk: TextChunk) => {
    if (busy) return;
    const existing = edits.find((e) => e.itemKey === chunk.key);
    if (existing) {
      setSelection({ type: "edit", editId: existing.id });
      fillFormFromEdit(existing, Math.round(chunk.fontSize * 10) / 10);
    } else {
      setSelection({ type: "chunk", chunk });
      setFontSize(Math.round(chunk.fontSize * 10) / 10);
      // Mặc định dùng đúng phông + độ đậm/nghiêng nhận diện được của đoạn chữ gốc để chữ thay vào khớp nhất
      setFontFamily(chunk.font?.family ?? "sans");
      setColor(DEFAULT_TEXT_COLOR);
      setCoverColor(DEFAULT_COVER_COLOR);
      editor.loadLines([
        {
          runs: [makeRun(chunk.str, { bold: chunk.font?.bold ?? false, italic: chunk.font?.italic ?? false, size: null })],
        },
      ]);
      // Mặc định cỡ chữ = đúng cỡ chữ văn bản gốc; không tự thu (ô tự thu mặc định tắt)
      setAutoFit(false);
    }
  };

  const selectEdit = (edit: TextEdit) => {
    if (busy) return;
    setSelection({ type: "edit", editId: edit.id });
    fillFormFromEdit(edit);
  };

  /* ----- Chọn đoạn chữ theo vị trí chuột: rê đâu sáng đó, bấm là chọn đúng dòng gần nhất ----- */

  const chunkAtEvent = (e: React.MouseEvent<HTMLDivElement>): TextChunk | null => {
    if (!viewSize) return null;
    const rect = e.currentTarget.getBoundingClientRect();
    const xPt = (e.clientX - rect.left) / viewScale;
    const yPt = pageHeightPt - (e.clientY - rect.top) / viewScale;
    return nearestChunk(chunks, xPt, yPt);
  };

  const onChunkHover = (e: React.MouseEvent<HTMLDivElement>) => {
    if (busy) return;
    const c = chunkAtEvent(e);
    const key = c?.key ?? null;
    setHoverKey((prev) => (prev === key ? prev : key));
  };

  const onChunkClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (busy) return;
    const c = chunkAtEvent(e);
    if (c) selectChunk(c);
  };

  const removeEdit = (id: string) => {
    setEdits((prev) => prev.filter((e) => e.id !== id));
    setSelection((prev) => (prev?.type === "edit" && prev.editId === id ? null : prev));
  };

  const applyEdit = async () => {
    if (!selection || busy) return;
    let size = clampFontSize(fontSize);
    const editFont: EditorFontId = fontFamily;
    let lines = editor.readLines();
    // Đồng bộ state với nội dung người dùng vừa gõ (để lần đổi lựa chọn sau không đổ lại nội dung cũ)
    editor.loadLines(lines);
    const hasText = hasAnyText(lines);
    const curEdit = selection.type === "edit" ? edits.find((e) => e.id === selection.editId) : null;
    const fitWidth =
      selection.type === "chunk" ? selection.chunk.width : curEdit?.kind !== "add" ? (curEdit?.originalWidth ?? 0) : 0;

    // Đo bề rộng thực của chữ mới (cộng dồn từng run đậm/nghiêng/cỡ riêng)
    let textW = 0;
    if (hasText) {
      try {
        textW = await measureLinesWidth(lines, size, editFont);
      } catch {
        textW = 0;
      }
    }

    // Tự thu cỡ chữ (chỉ khi người dùng tự tick): thu cả cỡ chung lẫn cỡ riêng của từng run cho vừa bề rộng dòng cũ
    if (autoFit && hasText && fitWidth > 0 && textW > fitWidth + 0.5) {
      const requested = size;
      const fitted = scaleFontSizes(lines, size, fitWidth / textW);
      lines = fitted.lines;
      size = fitted.size;
      setFontSize(fitted.size);
      setAutoFit(false);
      editor.loadLines(lines);
      try {
        textW = await measureLinesWidth(lines, size, editFont);
      } catch {
        // giữ textW cũ
      }
      toast({
        variant: "info",
        title: "Đã tự thu cỡ chữ",
        description: `Từ ${requested} pt → ${fitted.size} pt cho vừa bề rộng dòng cũ. Giờ bạn có thể chỉnh cỡ chữ tùy ý rồi bấm Cập nhật.`,
      });
    }

    if (selection.type === "chunk") {
      editCounter.current += 1;
      const id = `e${editCounter.current}`;
      const edit = createChunkEdit({
        id,
        pageIndex,
        chunk: selection.chunk,
        coverColor,
        text: hasText ? { size, color, font: editFont, lines, textW } : undefined,
      });
      setEdits((prev) => [...prev, edit]);
      setSelection({ type: "edit", editId: id });
      return;
    }

    const cur = edits.find((e) => e.id === selection.editId);
    if (!cur) return;
    setEdits((prev) =>
      prev.map((e) =>
        e.id === cur.id ? applyTextToEdit(e, { size, color, font: editFont, lines, textW, coverColor }) : e,
      ),
    );
  };

  const onAddClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (busy || mode !== "add" || pageRotated || !viewSize) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const xPt = (e.clientX - rect.left) / viewScale;
    const yPt = pageHeightPt - (e.clientY - rect.top) / viewScale;
    editCounter.current += 1;
    const id = `e${editCounter.current}`;
    const edit = createAddEdit({ id, pageIndex, x: xPt, y: yPt });
    setEdits((prev) => [...prev, edit]);
    setSelection({ type: "edit", editId: id });
    setFontSize(12);
    setFontFamily("bevietnam");
    setColor(DEFAULT_TEXT_COLOR);
    setCoverColor(DEFAULT_COVER_COLOR);
    setAutoFit(false);
    editor.loadLines(edit.text!.lines);
  };

  /* -------------------------------- Xuất PDF -------------------------------- */

  const handleExport = async () => {
    if (!doc || edits.length === 0 || busy) return;
    setError(null);
    setResult(null);
    try {
      const res = await exportPdf({
        dialogTitle: "Lưu PDF đã sửa chữ",
        sourcePath: filePath,
        suffix: "_sua-chu",
        onStart: () => setBusy({ done: 0, total: edits.length }),
        onProgress: (done, total) => setBusy({ done, total }),
        build: async (report) => {
          // Đọc lại file gốc từ đĩa (không giữ buffer thừa) và kiểm tra file chưa bị thay đổi.
          const sourceBytes = await readVerifiedSource({
            path: filePath,
            name: fileName,
            size: fileSize,
            mtimeMs: fileMtime,
          });
          const bytes = await buildEditedPdf({
            sourceBytes,
            edits,
            title: stemOf(fileName),
            onProgress: report,
          });
          return { bytes, meta: `${edits.length} thay đổi trên ${editedPages} trang · ${formatBytes(bytes.length)}` };
        },
      });
      if (!res) return;
      setResult(res);
      toast({ variant: "success", title: "Đã xuất PDF đã sửa chữ", description: baseName(res.path) });
    } catch (e) {
      setError(toErrorInfo(e));
    } finally {
      setBusy(null);
    }
  };

  /* ---------------------------------- UI ---------------------------------- */

  const changePage = (next: number) => {
    if (busy) return;
    setPageIndex(Math.max(0, Math.min(pageCount - 1, next)));
  };

  return (
    <div className="mx-auto max-w-6xl px-8 py-7">
      <PageHeader
        icon={FilePenLine}
        title="Sửa chữ PDF"
        description="Bấm vào một đoạn chữ trên trang để thay bằng chữ mới (che chữ cũ bằng ô màu nền rồi viết đè lên), hoặc chèn thêm chữ ở vị trí bất kỳ. Không tự xuống dòng/reflow như Word."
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
              "flex min-h-[340px] w-full cursor-pointer flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-slate-300 bg-white/70 text-slate-500 transition-colors hover:border-brand-400 hover:bg-brand-50/40 hover:text-brand-700",
              isDragging && "border-brand-500 bg-brand-50 text-brand-700",
            )}
          >
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-50 text-brand-600">
              <FilePenLine className="h-7 w-7" />
            </div>
            <div className="text-center">
              <p className="text-base font-medium text-slate-700">Kéo file PDF vào đây hoặc bấm để chọn</p>
              <p className="mt-1 text-sm text-slate-400">Sửa lỗi chính tả, đổi số/ngày tháng, điền thêm chữ… ngay trên máy</p>
            </div>
          </button>
          <div className="mt-5 grid gap-3 sm:grid-cols-3">
            {[
              { n: "1", t: "Mở file PDF", d: "Hợp đồng, đơn từ, biểu mẫu… (trang không xoay)." },
              { n: "2", t: "Bấm vào đoạn chữ cần sửa", d: "Gõ nội dung mới, chọn cỡ chữ, đậm, màu chữ và màu nền che." },
              { n: "3", t: "Xuất PDF đã sửa", d: "Phần còn lại giữ nguyên vector; file gốc không bị thay đổi." },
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
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_330px] xl:grid-cols-[minmax(0,1fr)_360px]">
          {/* Cột trái: viewer */}
          <Card className="min-w-0 overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-2.5">
              <div className="flex items-center gap-1.5">
                <Button variant="outline" size="icon-sm" onClick={() => changePage(pageIndex - 1)} disabled={pageIndex <= 0 || busy !== null} title="Trang trước">
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                <span className="min-w-[104px] text-center text-sm font-medium tabular-nums text-slate-700">
                  Trang {pageIndex + 1} / {pageCount}
                </span>
                <Button variant="outline" size="icon-sm" onClick={() => changePage(pageIndex + 1)} disabled={pageIndex >= pageCount - 1 || busy !== null} title="Trang sau">
                  <ChevronRight className="h-4 w-4" />
                </Button>
                {pageEdits.length > 0 && (
                  <span className="ml-1 rounded-full bg-brand-50 px-2 py-0.5 text-[11px] font-medium text-brand-700 ring-1 ring-brand-200">
                    {pageEdits.length} thay đổi
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1.5">
                <div className="flex rounded-lg bg-slate-100 p-0.5">
                  <button
                    type="button"
                    disabled={busy !== null || pageRotated}
                    onClick={() => {
                      setMode("edit");
                      setHoverKey(null);
                    }}
                    className={cn(
                      "inline-flex cursor-pointer items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50",
                      mode === "edit" ? "bg-white text-brand-700 shadow-sm" : "text-slate-500 hover:text-slate-700",
                    )}
                    title="Rê chuột lên trang để thấy dòng sẽ chọn, bấm để sửa"
                  >
                    <MousePointerClick className="h-3.5 w-3.5" /> Sửa chữ
                  </button>
                  <button
                    type="button"
                    disabled={busy !== null || pageRotated}
                    onClick={() => {
                      setMode("add");
                      setSelection(null);
                      setHoverKey(null);
                    }}
                    className={cn(
                      "inline-flex cursor-pointer items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50",
                      mode === "add" ? "bg-white text-brand-700 shadow-sm" : "text-slate-500 hover:text-slate-700",
                    )}
                    title="Bấm vào vị trí bất kỳ trên trang để chèn chữ mới"
                  >
                    <Type className="h-3.5 w-3.5" /> Thêm chữ
                  </button>
                </div>
                <Button variant="ghost" size="icon-sm" onClick={() => setZoom((z) => Math.max(0.6, Math.round((z - 0.25) * 100) / 100))} disabled={zoom <= 0.6} title="Thu nhỏ">
                  <Minus className="h-3.5 w-3.5" />
                </Button>
                <button
                  type="button"
                  onClick={() => setZoom(1)}
                  className="min-w-[52px] cursor-pointer rounded-md px-1.5 py-1 text-xs font-medium tabular-nums text-slate-600 hover:bg-slate-100"
                  title="Vừa khung"
                >
                  {Math.round(zoom * 100)}%
                </button>
                <Button variant="ghost" size="icon-sm" onClick={() => setZoom((z) => Math.min(2.5, Math.round((z + 0.25) * 100) / 100))} disabled={zoom >= 2.5} title="Phóng to">
                  <Plus className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>

            {pageRotated && (
              <div className="border-b border-amber-100 bg-amber-50 px-4 py-2.5 text-xs leading-relaxed text-amber-800">
                Trang {pageIndex + 1} đang xoay sẵn {pageRotation}° trong file gốc — sửa chữ hiện hỗ trợ trang không xoay. Hãy dùng tab{" "}
                <span className="font-semibold">Chỉnh trang PDF</span> để xuất bản đã xoay về 0° rồi mở lại ở đây.
              </div>
            )}

            <div ref={viewerBoxRef} className="thin-scroll max-h-[calc(100vh-330px)] min-h-[420px] overflow-auto bg-slate-200/60 p-4">
              <div className="mx-auto flex w-full justify-center">
                <div className="relative inline-block leading-none" style={viewSize ? { width: viewSize.w, height: viewSize.h } : undefined}>
                  <canvas ref={canvasRef} className="block rounded-[2px] bg-white shadow-md" style={viewSize ? { width: viewSize.w, height: viewSize.h } : undefined} />

                  {viewSize && (
                    <EditOverlay
                      viewSize={viewSize}
                      viewScale={viewScale}
                      pageHeightPt={pageHeightPt}
                      mode={mode}
                      pageRotated={pageRotated}
                      chunks={chunks}
                      pageEdits={pageEdits}
                      hoverKey={hoverKey}
                      selection={selection}
                      onChunkHover={onChunkHover}
                      onChunkLeave={() => setHoverKey(null)}
                      onChunkClick={onChunkClick}
                      onAddClick={onAddClick}
                      onSelectEdit={selectEdit}
                    />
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
              <span>
                {pageRotated
                  ? "Trang xoay sẵn — chưa hỗ trợ sửa trực tiếp"
                  : mode === "edit"
                    ? chunks.length === 0
                      ? "Trang này không có lớp chữ (PDF scan/ảnh) — dùng “Thêm chữ” để chèn chữ mới"
                      : `Rê chuột để thấy dòng sẽ chọn, bấm để sửa (${chunks.length} đoạn chữ)`
                    : "Bấm vào vị trí bất kỳ trên trang để chèn chữ mới"}
              </span>
              {pageEdits.length > 0 && !busy && (
                <button
                  type="button"
                  onClick={() => {
                    setEdits((prev) => prev.filter((e) => e.pageIndex !== pageIndex));
                    setSelection(null);
                  }}
                  className="cursor-pointer font-medium text-rose-600 hover:underline"
                >
                  Xóa thay đổi trang này
                </button>
              )}
            </div>
          </Card>

          {/* Cột phải: file + editor + xuất */}
          <div className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle>File đang xử lý</CardTitle>
              </CardHeader>
              <CardContent className="space-y-1.5 pt-2 text-sm">
                <p className="break-all font-medium text-slate-800">{fileName}</p>
                <p className="text-xs text-slate-500">
                  {pageCount} trang · {formatBytes(fileSize)} · {edits.length} thay đổi trên {editedPages} trang
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>
                  {pageRotated
                    ? "Trang xoay sẵn"
                    : selection
                      ? selectedEdit?.kind === "add" || (selection.type === "chunk" && mode === "add")
                        ? "Chữ thêm mới"
                        : "Sửa đoạn chữ"
                      : "Sửa chữ trên trang"}
                </CardTitle>
                <CardDescription>
                  {pageRotated
                    ? "Chuyển sang trang khác hoặc xuất bản đã xoay về 0° trước."
                    : selection
                      ? "Chỉnh nội dung, cỡ chữ, màu rồi bấm Áp dụng / Cập nhật."
                      : mode === "edit"
                        ? "Bấm vào một đoạn chữ trên trang để bắt đầu."
                        : "Bấm vào vị trí muốn chèn chữ trên trang."}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3 pt-3">
                {pageRotated ? null : !selection ? (
                  <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/60 px-3.5 py-3 text-xs leading-relaxed text-slate-500">
                    {mode === "edit" ? (
                      chunks.length === 0 ? (
                        <>
                          Trang này không có lớp chữ để sửa (có thể là PDF scan/ảnh). Bạn vẫn có thể chọn chế độ{" "}
                          <span className="font-medium text-slate-700">“Thêm chữ”</span> ở thanh công cụ để chèn chữ mới lên trang.
                        </>
                      ) : (
                        <>
                          Rê chuột lên trang để thấy dòng sẽ được chọn, bấm vào dòng chữ cần sửa. Đoạn chữ được chọn sẽ được{" "}
                          <span className="font-medium text-slate-700">che bằng ô màu nền</span> (mặc định trắng) rồi viết chữ mới đè lên
                          đúng vị trí cũ. Để trống ô “Chữ mới” nếu chỉ muốn xóa chữ.
                        </>
                      )
                    ) : (
                      <>Chọn chế độ “Thêm chữ” ở thanh công cụ rồi bấm vào vị trí bất kỳ trên trang để chèn chữ mới.</>
                    )}
                  </div>
                ) : (
                  <>
                    {selection.type === "chunk" ? (
                      <div>
                        <p className="mb-1 text-[11px] font-medium text-slate-500">Chữ gốc</p>
                        <p className="max-h-20 overflow-y-auto whitespace-pre-wrap break-words rounded-lg bg-slate-50 px-2.5 py-2 text-xs text-slate-600 ring-1 ring-slate-200">
                          {selection.chunk.str}
                        </p>
                      </div>
                    ) : selectedEdit?.originalText ? (
                      <div>
                        <p className="mb-1 text-[11px] font-medium text-slate-500">Chữ gốc</p>
                        <p className="max-h-20 overflow-y-auto whitespace-pre-wrap break-words rounded-lg bg-slate-50 px-2.5 py-2 text-xs text-slate-600 ring-1 ring-slate-200">
                          {selectedEdit.originalText}
                        </p>
                      </div>
                    ) : null}

                    <RichTextEditor
                      label={selectedEdit?.kind === "add" ? "Nội dung chữ" : "Chữ mới (để trống = chỉ che/xóa chữ cũ)"}
                      placeholder={selectedEdit?.kind === "add" ? "Nội dung chữ…" : "Chữ mới… (để trống = chỉ che/xóa chữ cũ)"}
                      editorRef={editorRef}
                      disabled={busy !== null}
                      fmt={editor.fmt}
                      fontFamily={fontFamily}
                      fontSize={fontSize}
                      onToggle={editor.toggleInline}
                      onRunSize={(v) => editor.applyRunSize(v, clampFontSize(fontSize))}
                      onSync={editor.syncFmt}
                    />

                    <p className="rounded-lg bg-brand-50/70 px-2.5 py-2 text-[11px] leading-relaxed text-brand-950/80 ring-1 ring-brand-100">
                      Soạn trực tiếp như Word: <span className="font-semibold">bôi đen chữ</span> trong khung rồi bấm{" "}
                      <span className="font-semibold">B</span> (in đậm), <span className="font-semibold">I</span> (in nghiêng) hoặc chọn{" "}
                      <span className="font-semibold">cỡ chữ</span> để định dạng riêng phần đó — vd bôi đen “chào” trong “chào bạn” rồi bấm B. Không
                      bôi đen gì thì B / I / cỡ chữ áp cho cả đoạn.
                    </p>

                    <div>
                      <label htmlFor="edit-font" className="mb-1 block text-[11px] font-medium text-slate-500">
                        Phông chữ
                      </label>
                      <select
                        id="edit-font"
                        value={fontFamily}
                        disabled={busy !== null}
                        onChange={(e) => setFontFamily(e.target.value as EditorFontId)}
                        className="h-9 w-full cursor-pointer rounded-lg border border-slate-200 bg-white px-2.5 text-sm text-slate-800 outline-none focus:border-brand-400 focus:ring-2 focus:ring-brand-100 disabled:opacity-60"
                      >
                        {EDITOR_FONTS.map((f) => (
                          <option key={f.id} value={f.id}>
                            {f.label} — {f.hint}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label htmlFor="edit-size" className="mb-1 block text-[11px] font-medium text-slate-500">
                        Cỡ chữ chung (pt)
                      </label>
                      <input
                        id="edit-size"
                        type="number"
                        min={4}
                        max={200}
                        step={0.5}
                        disabled={busy !== null}
                        value={Number.isFinite(fontSize) ? fontSize : ""}
                        onChange={(e) => {
                          setFontSize(e.target.value === "" ? NaN : Number(e.target.value));
                          // Cỡ chữ chung áp cho cả đoạn: bỏ các cỡ riêng đã đặt để mọi chữ cùng đổi theo
                          editor.loadLines(setAllSize(editor.readLines(), null));
                          // Người dùng tự nhập cỡ chữ -> tôn trọng đúng cỡ đó, không tự thu nữa
                          setAutoFit(false);
                        }}
                        className="h-9 w-28 rounded-lg border border-slate-200 bg-white px-2.5 text-sm tabular-nums text-slate-800 outline-none focus:border-brand-400 focus:ring-2 focus:ring-brand-100 disabled:opacity-60"
                      />
                    </div>

                    <div className={cn("grid gap-2.5", selectedEdit?.kind === "add" ? "grid-cols-1" : "grid-cols-2")}>
                      <div>
                        <label htmlFor="edit-color" className="mb-1 block text-[11px] font-medium text-slate-500">
                          Màu chữ
                        </label>
                        <div className="flex h-9 items-center gap-2 rounded-lg border border-slate-200 bg-white px-2">
                          <input
                            id="edit-color"
                            type="color"
                            value={color}
                            disabled={busy !== null}
                            onChange={(e) => setColor(e.target.value)}
                            className="h-6 w-8 cursor-pointer rounded border-0 bg-transparent p-0"
                          />
                          <span className="font-mono text-[11px] uppercase text-slate-500">{color}</span>
                        </div>
                      </div>
                      {selectedEdit?.kind !== "add" && (
                        <div>
                          <label htmlFor="edit-cover" className="mb-1 block text-[11px] font-medium text-slate-500">
                            Màu nền che chữ cũ
                          </label>
                          <div className="flex h-9 items-center gap-2 rounded-lg border border-slate-200 bg-white px-2">
                            <input
                              id="edit-cover"
                              type="color"
                              value={coverColor}
                              disabled={busy !== null}
                              onChange={(e) => setCoverColor(e.target.value)}
                              className="h-6 w-8 cursor-pointer rounded border-0 bg-transparent p-0"
                            />
                            <span className="font-mono text-[11px] uppercase text-slate-500">{coverColor}</span>
                          </div>
                        </div>
                      )}
                    </div>

                    {(selection.type === "chunk" || (selectedEdit && selectedEdit.kind !== "add")) && (
                      <label className="flex cursor-pointer items-start gap-2 rounded-lg bg-slate-50 px-2.5 py-2 text-[11px] leading-relaxed text-slate-600 ring-1 ring-slate-200">
                        <input
                          id="edit-autofit"
                          type="checkbox"
                          checked={autoFit}
                          disabled={busy !== null}
                          onChange={(e) => setAutoFit(e.target.checked)}
                          className="mt-0.5 accent-brand-600"
                        />
                        <span>
                          <span className="font-medium text-slate-700">Tự thu cỡ chữ cho vừa bề rộng dòng cũ (mặc định tắt)</span> — bình thường
                          chữ mới giữ đúng cỡ chữ của dòng gốc. Tick ô này nếu muốn chữ dài hơn tự nhỏ lại cho vừa chỗ cũ.
                        </span>
                      </label>
                    )}

                    <div className="flex flex-wrap gap-2 pt-0.5">
                      <Button size="sm" onClick={() => void applyEdit()} disabled={busy !== null}>
                        <Check className="h-3.5 w-3.5" /> {selection.type === "chunk" ? "Áp dụng" : "Cập nhật"}
                      </Button>
                      {selection.type === "edit" && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => removeEdit(selection.editId)}
                          disabled={busy !== null}
                          className="text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                        >
                          <Eraser className="h-3.5 w-3.5" /> Xóa thay đổi này
                        </Button>
                      )}
                      <Button variant="ghost" size="sm" onClick={() => setSelection(null)} disabled={busy !== null}>
                        Bỏ chọn
                      </Button>
                    </div>
                    <p className="text-[11px] leading-relaxed text-slate-400">
                      Chữ cũ được che bằng ô màu nền rồi vẽ chữ mới lên trên. Phông chữ được nhận tự động theo chữ gốc (Arial / Times New Roman /
                      Courier / Be Vietnam Pro) — đổi ở mục “Phông chữ” nếu thấy chưa khớp. Không tự xuống dòng / reflow.
                    </p>
                  </>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardContent className="space-y-3 pt-5">
                {busy ? (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs text-slate-600">
                      <span className="font-medium">Đang xuất PDF đã sửa…</span>
                      <span className="tabular-nums">
                        {busy.done}/{busy.total}
                      </span>
                    </div>
                    <Progress value={busy.total ? (busy.done / busy.total) * 100 : 0} />
                  </div>
                ) : (
                  <Button className="h-11 w-full text-[15px]" onClick={handleExport} disabled={edits.length === 0 || opening !== null}>
                    <FilePenLine className="h-4 w-4" /> Xuất PDF đã sửa ({edits.length})
                  </Button>
                )}
                {edits.length > 0 && !busy && (
                  <button
                    type="button"
                    onClick={() => {
                      setEdits([]);
                      setSelection(null);
                    }}
                    className="w-full cursor-pointer text-center text-[11px] font-medium text-rose-600 hover:underline"
                  >
                    Xóa tất cả thay đổi
                  </button>
                )}
                <p className="text-[11px] leading-relaxed text-slate-400">
                  File gốc không bị thay đổi. Phần PDF không sửa vẫn giữ nguyên dạng vector — chữ khác vẫn bôi đen copy được.
                </p>
                <p className="rounded-lg bg-amber-50 px-2.5 py-1.5 text-[11px] leading-relaxed text-amber-800 ring-1 ring-amber-200">
                  Lưu ý: chữ cũ bên dưới lớp che vẫn còn trong lớp text của PDF. Cần xóa vĩnh viễn thông tin nhạy cảm thì dùng tab{" "}
                  <span className="font-semibold">Che thông tin</span>.
                </p>
              </CardContent>
            </Card>

            {result && (
              <OutputCard
                path={result.path}
                meta={`PDF · ${result.meta}`}
                note="File gốc chưa bị xóa. Hãy mở xem lại để chắc chắn chữ mới nằm đúng chỗ và không đè lên nội dung khác."
                onPreview={() => setPreviewOpen(true)}
                previewLabel="Xem thử file PDF đã sửa"
              />
            )}
          </div>
        </div>
      )}

      <PdfPreviewDialog
        open={previewOpen}
        onOpenChange={setPreviewOpen}
        data={result?.bytes ?? null}
        description="File PDF sau khi sửa chữ — kiểm tra chữ mới nằm đúng chỗ, đúng phông và không đè lên nội dung khác."
      />
    </div>
  );
}
