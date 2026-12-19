import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { DndContext, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { SortableContext, rectSortingStrategy } from "@dnd-kit/sortable";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { degrees, PDFDocument } from "pdf-lib";
import { FilePlus2, Files, Loader2, Scissors, X } from "lucide-react";
import { PageHeader } from "../../components/PageHeader";
import { OutputCard } from "../../components/OutputCard";
import { PdfPreviewDialog } from "../../components/PdfPreviewDialog";
import { WatermarkPanel } from "../../components/WatermarkPanel";
import { Button } from "../../components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../../components/ui/card";
import { ErrorBox } from "../../components/ui/error-box";
import { Progress } from "../../components/ui/progress";
import { useToast } from "../../components/ui/toast";
import { useTauriDragDrop } from "../../lib/dragDrop";
import { WATERMARK_DEFAULT, type WatermarkSpec } from "../../lib/cardLayout";
import { toErrorInfo, type ErrorInfo } from "../../lib/errors";
import { pickFiles, writeFile } from "../../lib/ipc";
import { baseName, dirOf, extOf, joinPath, stemOf } from "../../lib/names";
import { parsePageRanges, rangeLabel } from "../../lib/pageRange";
import { exportPdf, type ExportResult } from "../../lib/pdf/pdfExport";
import { openLocalPdf, readVerifiedSource } from "../../lib/pdf/pdfFile";
import { applyPdfMetadata } from "../../lib/pdf/pdfMeta";
import { drawWatermarkOnAllPages } from "../../lib/pdf/pdfWatermark";
import { destroyPdfDoc } from "../../lib/pdfjs";
import { cn, formatBytes } from "../../lib/utils";
import { SortablePageCard } from "./SortablePageCard";
import {
  createPageItems,
  movePageItem,
  pageDisplayRotation,
  removePageItem,
  rotatePageItem,
  usedSourceDocs,
  type PageItem,
  type SourceDoc,
} from "./pdfPagesModel";

/**
 * TN2 — Chỉnh trang PDF.
 * Phần nghiệp vụ thuần (tạo trang, xoay, kéo-thả, lọc file nguồn) nằm ở `pdfPagesModel.ts`;
 * phần hiển thị thẻ trang nằm ở `SortablePageCard.tsx` / `PageThumb.tsx`.
 */
export function PdfPagesPage({ active }: { active: boolean }) {
  const { toast } = useToast();
  const [sources, setSources] = useState<SourceDoc[]>([]);
  const [pages, setPages] = useState<PageItem[]>([]);
  const [docsVersion, setDocsVersion] = useState(0);
  const [adding, setAdding] = useState<string | null>(null);
  const [error, setError] = useState<ErrorInfo | null>(null);
  const [busy, setBusy] = useState<{ label: string; done: number; total: number } | null>(null);
  const [result, setResult] = useState<ExportResult | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [splitInput, setSplitInput] = useState("");
  const [splitError, setSplitError] = useState<string | null>(null);
  const [splitResult, setSplitResult] = useState<{ dir: string; files: string[] } | null>(null);
  // Watermark chữ mờ đóng lên các trang khi xuất / tách (mặc định TẮT)
  const [watermark, setWatermark] = useState<WatermarkSpec>({ ...WATERMARK_DEFAULT });

  const docsRef = useRef(new Map<string, PDFDocumentProxy>());
  const idCounter = useRef(0);
  const pagesRef = useRef(pages);
  pagesRef.current = pages;

  useEffect(() => {
    const docs = docsRef.current;
    return () => {
      for (const doc of docs.values()) destroyPdfDoc(doc);
      docs.clear();
    };
  }, []);

  const addPdfPaths = useCallback(
    async (paths: string[]) => {
      const pdfPaths = paths.filter((p) => extOf(p) === "pdf");
      if (pdfPaths.length === 0) {
        toast({ variant: "error", title: "Chỉ nhận file PDF", description: "Hãy thả file có đuôi .pdf." });
        return;
      }
      setError(null);
      for (const path of pdfPaths) {
        const name = baseName(path);
        if (sources.some((s) => s.path.toLowerCase() === path.toLowerCase())) {
          toast({ variant: "info", title: "File đã có trong danh sách", description: name });
          continue;
        }
        setAdding(name);
        try {
          const { doc, stat } = await openLocalPdf(path);
          const baseRotations: number[] = [];
          for (let i = 0; i < doc.numPages; i += 1) {
            const page = await doc.getPage(i + 1);
            baseRotations.push(page.rotate);
          }
          idCounter.current += 1;
          const sourceId = `s${idCounter.current}`;
          const pageItems = createPageItems(sourceId, name, baseRotations);
          docsRef.current.set(sourceId, doc);
          setDocsVersion((v) => v + 1);
          setSources((prev) => [
            ...prev,
            { id: sourceId, path, name, size: stat.size, mtimeMs: stat.mtimeMs, pageCount: doc.numPages },
          ]);
          setPages((prev) => [...prev, ...pageItems]);
        } catch (e) {
          setError(toErrorInfo(e));
        } finally {
          setAdding(null);
        }
      }
    },
    [sources, toast],
  );

  const handleDrop = useCallback(
    (paths: string[]) => {
      void addPdfPaths(paths);
    },
    [addPdfPaths],
  );
  const isDragging = useTauriDragDrop(active, handleDrop);

  const pickPdfs = async () => {
    const paths = await pickFiles({
      title: "Chọn file PDF",
      multiple: true,
      filters: [{ name: "PDF", extensions: ["pdf"] }],
    });
    if (paths.length > 0) await addPdfPaths(paths);
  };

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));
  const pageKeys = useMemo(() => pages.map((p) => p.key), [pages]);

  const handleDragEnd = (event: DragEndEvent) => {
    const { active: activeItem, over } = event;
    if (!over) return;
    setPages((prev) => movePageItem(prev, String(activeItem.id), String(over.id)));
  };

  const rotatePage = (key: string, delta: number) => {
    setPages((prev) => rotatePageItem(prev, key, delta));
  };

  const deletePage = (key: string) => {
    setPages((prev) => removePageItem(prev, key));
  };

  const clearAll = () => {
    for (const doc of docsRef.current.values()) destroyPdfDoc(doc);
    docsRef.current.clear();
    setSources([]);
    setPages([]);
    setResult(null);
    setSplitResult(null);
    setSplitInput("");
    setSplitError(null);
    setError(null);
  };

  /**
   * Đọc lại file gốc từ đĩa (lúc xuất) — tránh giữ buffer thừa và tránh bẫy pdf.js detach ArrayBuffer;
   * đồng thời kiểm tra file chưa bị xóa / đổi nội dung so với lúc thêm vào.
   */
  const loadFreshDocs = async (used: SourceDoc[]): Promise<Map<string, PDFDocument>> => {
    const fresh = new Map<string, PDFDocument>();
    for (const s of used) {
      const bytes = await readVerifiedSource(s);
      try {
        fresh.set(s.id, await PDFDocument.load(bytes));
      } catch (e) {
        const detail = e instanceof Error ? e.message : String(e);
        throw {
          code: "PDF_LOAD",
          message: `Không mở lại được file gốc "${s.name}" để xuất.`,
          detail,
        };
      }
    }
    return fresh;
  };

  /** Chép 1 trang từ tài liệu nguồn sang tài liệu đích, giữ đúng góc xoay thực (gốc + người dùng). */
  const appendPage = async (out: PDFDocument, fresh: Map<string, PDFDocument>, item: PageItem, index: number) => {
    const src = fresh.get(item.sourceId);
    if (!src) throw { code: "SOURCE_MISSING", message: `Thiếu file nguồn cho trang ${index + 1}.` };
    const [copied] = await out.copyPages(src, [item.pageIndex]);
    copied.setRotation(degrees(pageDisplayRotation(item)));
    out.addPage(copied);
  };

  const handleExport = async () => {
    const current = pagesRef.current;
    if (current.length === 0) return;
    setError(null);
    setResult(null);
    const firstSource = sources.find((s) => s.id === current[0].sourceId) ?? sources[0];
    if (!firstSource) return;
    try {
      const res = await exportPdf({
        dialogTitle: "Lưu PDF đã chỉnh",
        sourcePath: firstSource.path,
        suffix: "_chinh-sua",
        onStart: () => setBusy({ label: "Đang xuất PDF…", done: 0, total: current.length }),
        onProgress: (done, total) => setBusy({ label: "Đang xuất PDF…", done, total }),
        build: async (report) => {
          const fresh = await loadFreshDocs(usedSourceDocs(sources, current));
          const out = await PDFDocument.create();
          for (let i = 0; i < current.length; i += 1) {
            await appendPage(out, fresh, current[i], i);
            report(i + 1, current.length);
          }
          await drawWatermarkOnAllPages(out, watermark);
          applyPdfMetadata(out, stemOf(firstSource.path));
          const bytes = await out.save({ useObjectStreams: true });
          return { bytes, meta: `${current.length} trang · ${formatBytes(bytes.length)}` };
        },
      });
      if (!res) return;
      setResult(res);
      toast({ variant: "success", title: "Đã xuất PDF", description: baseName(res.path) });
    } catch (e) {
      setError(toErrorInfo(e));
    } finally {
      setBusy(null);
    }
  };

  const handleSplit = async () => {
    const current = pagesRef.current;
    const parsed = parsePageRanges(splitInput, current.length);
    if (parsed.error) {
      setSplitError(parsed.error);
      return;
    }
    setSplitError(null);
    setError(null);
    setSplitResult(null);

    const firstSource = sources.find((s) => s.id === current[0].sourceId) ?? sources[0];
    if (!firstSource) return;
    const baseStem = stemOf(firstSource.path);
    const outDir = joinPath(dirOf(firstSource.path), `${baseStem}_tach`);

    setBusy({ label: "Đang tách PDF…", done: 0, total: current.length });
    try {
      const fresh = await loadFreshDocs(usedSourceDocs(sources, current));
      const files: string[] = [];
      let done = 0;
      for (const range of parsed.ranges) {
        const out = await PDFDocument.create();
        for (let i = range.from - 1; i <= range.to - 1; i += 1) {
          await appendPage(out, fresh, current[i], i);
          done += 1;
          setBusy({ label: "Đang tách PDF…", done, total: current.length });
        }
        await drawWatermarkOnAllPages(out, watermark);
        applyPdfMetadata(out, `${baseStem} – trang ${rangeLabel(range)}`);
        const bytes = await out.save({ useObjectStreams: true });
        const written = await writeFile(joinPath(outDir, `${baseStem}_trang-${rangeLabel(range)}.pdf`), bytes);
        files.push(written.path);
      }
      setSplitResult({ dir: outDir, files });
      toast({ variant: "success", title: "Đã tách PDF", description: `${files.length} file trong thư mục ${baseStem}_tach` });
    } catch (e) {
      setError(toErrorInfo(e));
    } finally {
      setBusy(null);
    }
  };

  const totalSize = sources.reduce((sum, s) => sum + s.size, 0);
  const working = busy !== null || adding !== null;

  return (
    <div className="mx-auto max-w-6xl px-8 py-7">
      <PageHeader
        icon={Files}
        title="Chỉnh trang PDF"
        description="Ghép nhiều file PDF, kéo-thả để sắp xếp lại trang, xoay hoặc xóa trang, rồi tách theo khoảng trang. File gốc không bao giờ bị sửa."
        actions={
          <>
            {pages.length > 0 && (
              <Button variant="ghost" size="sm" onClick={clearAll} disabled={working}>
                <X className="h-3.5 w-3.5" /> Xóa tất cả
              </Button>
            )}
            <Button variant="outline" onClick={pickPdfs} disabled={working}>
              <FilePlus2 className="h-4 w-4" /> Thêm PDF
            </Button>
            <Button onClick={handleExport} disabled={pages.length === 0 || working}>
              {busy?.label === "Đang xuất PDF…" ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <FilePlus2 className="h-4 w-4" />
              )}
              Xuất PDF ({pages.length} trang)
            </Button>
          </>
        }
      />

      {error && <ErrorBox info={error} onDismiss={() => setError(null)} className="mb-4" />}

      {adding && (
        <div className="mb-4 flex items-center gap-2 rounded-xl border border-brand-100 bg-brand-50 px-4 py-3 text-sm text-brand-800">
          <Loader2 className="h-4 w-4 animate-spin" /> Đang đọc "{adding}"…
        </div>
      )}

      {busy && (
        <div className="mb-4 rounded-xl border border-slate-200 bg-white px-4 py-3">
          <div className="mb-2 flex items-center justify-between text-xs text-slate-600">
            <span className="font-medium">{busy.label}</span>
            <span className="tabular-nums">
              {busy.done}/{busy.total}
            </span>
          </div>
          <Progress value={busy.total ? (busy.done / busy.total) * 100 : 0} />
        </div>
      )}

      {pages.length === 0 && !adding ? (
        <button
          type="button"
          onClick={pickPdfs}
          disabled={working}
          className={cn(
            "flex min-h-[380px] w-full cursor-pointer flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-slate-300 bg-white/70 text-slate-500 transition-colors hover:border-brand-400 hover:bg-brand-50/40 hover:text-brand-700",
            isDragging && "border-brand-500 bg-brand-50 text-brand-700",
          )}
        >
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-50 text-brand-600">
            <Files className="h-7 w-7" />
          </div>
          <div className="text-center">
            <p className="text-base font-medium text-slate-700">Kéo file PDF vào đây hoặc bấm để chọn</p>
            <p className="mt-1 text-sm text-slate-400">Chọn được nhiều file · Kéo thả nhiều file PDF cùng lúc</p>
          </div>
        </button>
      ) : (
        <>
          {sources.length > 0 && (
            <div className="mb-4 flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span className="font-medium text-slate-600">{sources.length} file nguồn:</span>
              {sources.map((s) => (
                <span key={s.id} className="inline-flex max-w-[260px] items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1">
                  <span className="truncate" title={s.path}>
                    {s.name}
                  </span>
                  <span className="shrink-0 text-slate-400">· {s.pageCount} tr</span>
                </span>
              ))}
              <span className="text-slate-400">Tổng {formatBytes(totalSize)}</span>
            </div>
          )}

          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
            <SortableContext items={pageKeys} strategy={rectSortingStrategy}>
              <div className="grid grid-cols-[repeat(auto-fill,minmax(156px,1fr))] gap-3">
                {pages.map((item, index) => (
                  <SortablePageCard
                    key={item.key}
                    item={item}
                    index={index}
                    doc={docsRef.current.get(item.sourceId)}
                    onRotate={rotatePage}
                    onDelete={deletePage}
                    disabled={working}
                  />
                ))}
              </div>
            </SortableContext>
          </DndContext>
          <p className="mt-2 text-[11px] text-slate-400" data-version={docsVersion}>
            Mẹo: giữ chuột vào ảnh trang và kéo để đổi thứ tự (kéo được xuyên giữa các file). Nút ↺ ↻ để xoay, thùng rác để xóa trang.
          </p>
        </>
      )}

      {pages.length > 0 && (
        <div className="mt-6">
          <WatermarkPanel
            value={watermark}
            onChange={setWatermark}
            idPrefix="wm-pages"
            description="Đóng chéo giữa từng trang khi xuất / tách PDF, dùng font tiếng Việt nhúng sẵn. Mặc định tắt."
          />
        </div>
      )}

      {pages.length > 0 && (
        <Card className="mt-6">
          <CardHeader>
            <CardTitle className="flex items-center gap-1.5">
              <Scissors className="h-4 w-4 text-brand-600" /> Tách theo khoảng trang
            </CardTitle>
            <CardDescription>
              Tính theo thứ tự trang hiện tại (sau khi ghép / xếp lại). Mỗi khoảng xuất thành một file PDF riêng trong thư mục{" "}
              <span className="font-medium text-slate-600">&lt;tên file đầu&gt;_tach/</span> cạnh file gốc.
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-2">
            <div className="flex flex-wrap items-start gap-2">
              <div className="min-w-[220px] flex-1">
                <input
                  type="text"
                  value={splitInput}
                  onChange={(e) => {
                    setSplitInput(e.target.value);
                    setSplitError(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !working) void handleSplit();
                  }}
                  placeholder={`Ví dụ: 1-3, 5 (tài liệu hiện có ${pages.length} trang)`}
                  aria-label="Khoảng trang cần tách"
                  aria-invalid={splitError ? true : undefined}
                  className={cn(
                    "h-9 w-full rounded-lg border bg-white px-3 text-sm text-slate-800 outline-none transition-colors placeholder:text-slate-400 focus:ring-2",
                    splitError
                      ? "border-rose-300 focus:border-rose-400 focus:ring-rose-100"
                      : "border-slate-200 focus:border-brand-400 focus:ring-brand-100",
                  )}
                />
                {splitError && <p className="mt-1.5 text-xs text-rose-600">{splitError}</p>}
              </div>
              <Button variant="outline" onClick={handleSplit} disabled={working || pages.length === 0}>
                {busy?.label === "Đang tách PDF…" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Scissors className="h-4 w-4" />}
                Tách PDF
              </Button>
            </div>
            {splitResult && (
              <div className="mt-4">
                <OutputCard
                  title={`Đã tách xong ${splitResult.files.length} file`}
                  path={splitResult.dir}
                  note={splitResult.files.map((f) => baseName(f)).join(" · ")}
                />
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {result && (
        <div className="mt-5">
          <OutputCard
            path={result.path}
            meta={`PDF · ${result.meta}`}
            note="Các file gốc vẫn giữ nguyên trên máy."
            onPreview={() => setPreviewOpen(true)}
          />
        </div>
      )}

      <PdfPreviewDialog
        open={previewOpen}
        onOpenChange={setPreviewOpen}
        data={result?.bytes ?? null}
        description="File PDF sau khi ghép / xoay / xóa trang — kiểm tra thứ tự và chiều xoay trước khi dùng."
      />
    </div>
  );
}
