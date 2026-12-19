import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FileImage, FolderOpen, FolderPlus, Images, Play, ShieldCheck, Trash2, X } from "lucide-react";
import { PageHeader } from "../../components/PageHeader";
import { Button } from "../../components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "../../components/ui/card";
import { ErrorBox } from "../../components/ui/error-box";
import { Progress } from "../../components/ui/progress";
import { Slider } from "../../components/ui/slider";
import { useToast } from "../../components/ui/toast";
import { useTauriDragDrop } from "../../lib/dragDrop";
import { toErrorInfo, type ErrorInfo } from "../../lib/errors";
import {
  appCapabilities,
  cancelJob,
  pickFiles,
  pickFolder,
  processImages,
  revealInDir,
  scanImages,
  type AppCapabilities,
  type ImageEntry,
  type ImageFormat,
  type ImageJob,
  type JobSummary,
} from "../../lib/ipc";
import { baseName } from "../../lib/names";
import { cn, formatBytes, formatDuration } from "../../lib/utils";
import { ImageListCard } from "./ImageListCard";
import { ImageSummaryCard } from "./ImageSummaryCard";
import {
  IMAGE_EXT,
  IMAGE_FORMATS,
  IMAGE_SUFFIX,
  MAX_EDGE_MAX,
  MAX_EDGE_MIN,
  MAX_EDGE_OPTIONS,
  countWillResize,
  resolveMaxEdge,
} from "./imageOptions";

type BusyState = {
  jobId: string;
  done: number;
  total: number;
  current: string;
  originalBytes: number;
  outputBytes: number;
  failed: number;
};

/**
 * TN4 — Nén & đổi định dạng ảnh hàng loạt.
 * Hằng số + cách quy đổi cạnh dài tối đa ở `imageOptions.ts`; thẻ danh sách / thẻ kết quả ở
 * `ImageListCard.tsx` / `ImageSummaryCard.tsx`.
 */
export function ImagesPage({ active }: { active: boolean }) {
  const { toast } = useToast();

  const [caps, setCaps] = useState<AppCapabilities | null>(null);
  const [entries, setEntries] = useState<ImageEntry[]>([]);
  const [rootLabel, setRootLabel] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);

  const [format, setFormat] = useState<ImageFormat>("jpg");
  const [quality, setQuality] = useState(80);
  const [maxEdge, setMaxEdge] = useState(1920);
  /** Chuỗi người dùng tự nhập cạnh dài tối đa; rỗng = đang dùng preset `maxEdge`. */
  const [customEdge, setCustomEdge] = useState("");
  const [outputMode, setOutputMode] = useState<"next-to" | "custom">("next-to");
  const [outputDir, setOutputDir] = useState<string | null>(null);

  // Giá trị cạnh dài tối đa thực sự dùng khi chạy: ưu tiên ô tự nhập nếu có, kẹp trong [16, 30000].
  const { effectiveMaxEdge, customOutOfRange } = resolveMaxEdge(customEdge, maxEdge);

  const [busy, setBusy] = useState<BusyState | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const [summary, setSummary] = useState<JobSummary | null>(null);
  /** "Chữ ký" cài đặt + danh sách ảnh tại lúc chạy xong — để biết người dùng đã đổi thiết lập mà chưa chạy lại. */
  const [summaryKey, setSummaryKey] = useState<string | null>(null);
  const [error, setError] = useState<ErrorInfo | null>(null);
  const runningRef = useRef(false);

  const settingsKey = `${entries.length}|${format}|${quality}|${effectiveMaxEdge}|${outputMode}|${outputMode === "custom" ? (outputDir ?? "") : ""}`;
  const settingsChanged = summary !== null && summaryKey !== null && summaryKey !== settingsKey;

  useEffect(() => {
    appCapabilities()
      .then((c) => setCaps(c))
      .catch(() => setCaps({ webpOutput: false }));
  }, []);

  useEffect(() => {
    if (caps && !caps.webpOutput && format === "webp") setFormat("jpg");
  }, [caps, format]);

  const addEntries = useCallback((found: ImageEntry[], label: string | null) => {
    if (found.length === 0) return 0;
    setEntries((prev) => {
      const seen = new Set(prev.map((e) => e.path.toLowerCase()));
      const fresh = found.filter((e) => !seen.has(e.path.toLowerCase()));
      return [...prev, ...fresh];
    });
    if (label) setRootLabel(label);
    return found.length;
  }, []);

  const addPaths = useCallback(
    async (paths: string[]) => {
      setError(null);
      setScanning(true);
      setSummary(null);
      try {
        let total = 0;
        for (const p of paths) {
          const found = await scanImages(p, true);
          total += addEntries(found, null);
        }
        if (total === 0) {
          toast({
            variant: "info",
            title: "Không tìm thấy ảnh nào",
            description: "Hỗ trợ JPG, PNG, WebP, BMP, GIF, TIFF (HEIC sẽ báo lỗi khi xử lý).",
          });
        } else if (paths.length === 1) {
          setRootLabel(baseName(paths[0]));
        } else {
          setRootLabel(`${paths.length} mục đã chọn`);
        }
      } catch (e) {
        setError(toErrorInfo(e));
      } finally {
        setScanning(false);
      }
    },
    [addEntries, toast],
  );

  const handleDrop = useCallback(
    (paths: string[]) => {
      if (runningRef.current) return;
      void addPaths(paths);
    },
    [addPaths],
  );
  const isDragging = useTauriDragDrop(active, handleDrop);

  const pickImages = async () => {
    const paths = await pickFiles({
      title: "Chọn ảnh cần xử lý",
      multiple: true,
      filters: [{ name: "Ảnh", extensions: IMAGE_EXT }],
    });
    if (paths.length === 0) return;
    setError(null);
    setScanning(true);
    try {
      const found: ImageEntry[] = [];
      for (const p of paths) found.push(...(await scanImages(p, false)));
      addEntries(found, `${found.length} ảnh đã chọn`);
    } catch (e) {
      setError(toErrorInfo(e));
    } finally {
      setScanning(false);
    }
  };

  const pickOutputFolder = async () => {
    const dir = await pickFolder("Chọn thư mục lưu ảnh đã xử lý");
    if (dir) {
      setOutputDir(dir);
      setOutputMode("custom");
    }
  };

  const pickFolderSource = async () => {
    const dir = await pickFolder("Chọn thư mục chứa ảnh");
    if (dir) await addPaths([dir]);
  };

  const clearAll = () => {
    if (runningRef.current) return;
    setEntries([]);
    setRootLabel(null);
    setSummary(null);
    setError(null);
  };

  const removeEntry = (path: string) => {
    if (runningRef.current) return;
    setEntries((prev) => prev.filter((e) => e.path !== path));
  };

  const totalInput = useMemo(() => entries.reduce((s, e) => s + e.size, 0), [entries]);
  const unsupportedCount = useMemo(() => entries.filter((e) => !e.supported).length, [entries]);
  const willResizeCount = useMemo(() => countWillResize(entries, effectiveMaxEdge), [entries, effectiveMaxEdge]);

  const start = async () => {
    if (entries.length === 0 || runningRef.current) return;
    if (outputMode === "custom" && !outputDir) {
      setError({ code: "OUTPUT_DIR", message: "Hãy chọn thư mục lưu ảnh đã xử lý, hoặc chọn lưu cạnh file gốc." });
      return;
    }
    setError(null);
    setSummary(null);
    setCancelling(false);
    runningRef.current = true;
    const runKey = settingsKey;

    const jobId = `job-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const job: ImageJob = {
      jobId,
      files: entries.map((e) => e.path),
      format,
      quality,
      maxEdge: effectiveMaxEdge,
      outputDir: outputMode === "custom" ? outputDir : null,
      suffix: IMAGE_SUFFIX,
    };
    setBusy({ jobId, done: 0, total: entries.length, current: "", originalBytes: 0, outputBytes: 0, failed: 0 });

    try {
      const sum = await processImages(job, (p) => {
        setBusy((prev) => (prev && prev.jobId === jobId ? { ...prev, ...p } : prev));
      });
      setSummary(sum);
      setSummaryKey(runKey);
      if (sum.cancelled) {
        toast({
          variant: "info",
          title: "Đã hủy xử lý ảnh",
          description: `Đã xong ${sum.succeeded}/${sum.total} ảnh trước khi hủy.`,
        });
      } else if (sum.failed > 0) {
        toast({
          variant: "info",
          title: `Xong ${sum.succeeded}/${sum.total} ảnh`,
          description: `${sum.failed} file không xử lý được — xem chi tiết bên dưới.`,
        });
      } else {
        toast({ variant: "success", title: "Đã xử lý xong", description: `${sum.succeeded} ảnh · ${formatDuration(sum.durationMs)}` });
      }
    } catch (e) {
      setError(toErrorInfo(e));
    } finally {
      runningRef.current = false;
      setBusy(null);
      setCancelling(false);
    }
  };

  const cancel = async () => {
    if (!busy) return;
    setCancelling(true);
    try {
      await cancelJob(busy.jobId);
    } catch {
      setCancelling(false);
    }
  };

  const revealTarget = useMemo(() => {
    if (!summary) return null;
    if (summary.outputs.length > 0) return summary.outputs[0].output;
    if (outputMode === "custom" && outputDir) return outputDir;
    return entries[0]?.path ?? null;
  }, [summary, outputMode, outputDir, entries]);

  const openFolder = async () => {
    if (!revealTarget) return;
    try {
      await revealInDir(revealTarget);
    } catch (e) {
      toast({ variant: "error", title: "Không mở được thư mục", description: toErrorInfo(e).message });
    }
  };

  const working = busy !== null;
  const progressPct = busy && busy.total > 0 ? (busy.done / busy.total) * 100 : 0;

  return (
    <div className="mx-auto max-w-6xl px-8 py-7">
      <PageHeader
        icon={Images}
        title="Nén & đổi định dạng ảnh hàng loạt"
        description="Thả cả thư mục ảnh vào, chọn chất lượng và kích thước tối đa, đổi qua lại giữa JPG, PNG, WebP. Xử lý đa luồng bằng Rust ngay trên máy, không gửi ảnh đi đâu."
        actions={
          entries.length > 0 ? (
            <>
              <Button variant="ghost" size="sm" onClick={clearAll} disabled={working}>
                <Trash2 className="h-3.5 w-3.5" /> Xóa danh sách
              </Button>
              <Button variant="outline" onClick={pickImages} disabled={working || scanning}>
                <FileImage className="h-4 w-4" /> Thêm ảnh
              </Button>
              <Button variant="outline" onClick={pickFolderSource} disabled={working || scanning}>
                <FolderPlus className="h-4 w-4" /> Thêm thư mục
              </Button>
            </>
          ) : undefined
        }
      />

      {error && <ErrorBox info={error} onDismiss={() => setError(null)} className="mb-4" />}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px] xl:grid-cols-[minmax(0,1fr)_400px]">
        {/* Cột trái: danh sách ảnh */}
        <div className="min-w-0 space-y-4">
          {entries.length === 0 && !scanning ? (
            <button
              type="button"
              onClick={pickImages}
              className={cn(
                "flex min-h-[340px] w-full cursor-pointer flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-slate-300 bg-white/70 text-slate-500 transition-colors hover:border-brand-400 hover:bg-brand-50/40 hover:text-brand-700",
                isDragging && "border-brand-500 bg-brand-50 text-brand-700",
              )}
            >
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-50 text-brand-600">
                <Images className="h-7 w-7" />
              </div>
              <div className="text-center">
                <p className="text-base font-medium text-slate-700">Kéo ảnh hoặc cả thư mục vào đây</p>
                <p className="mt-1 text-sm text-slate-400">hoặc bấm để chọn ảnh · JPG · PNG · WebP · BMP · GIF · TIFF</p>
              </div>
            </button>
          ) : (
            <ImageListCard
              entries={entries}
              rootLabel={rootLabel}
              scanning={scanning}
              totalInput={totalInput}
              effectiveMaxEdge={effectiveMaxEdge}
              willResizeCount={willResizeCount}
              unsupportedCount={unsupportedCount}
              working={working}
              onRemove={removeEntry}
            />
          )}

          {summary && (
            <ImageSummaryCard
              summary={summary}
              settingsChanged={settingsChanged}
              revealTarget={revealTarget}
              onOpenFolder={openFolder}
            />
          )}
        </div>

        {/* Cột phải: cấu hình */}
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Định dạng đầu ra</CardTitle>
            </CardHeader>
            <CardContent className="pt-3">
              <div className="grid grid-cols-3 gap-1.5">
                {IMAGE_FORMATS.map((f) => {
                  const disabled = f.value === "webp" && caps !== null && !caps.webpOutput;
                  return (
                    <button
                      key={f.value}
                      type="button"
                      disabled={working || disabled}
                      title={disabled ? "Bản build này chưa hỗ trợ xuất WebP — vẫn đọc được ảnh WebP đầu vào" : undefined}
                      onClick={() => setFormat(f.value)}
                      className={cn(
                        "cursor-pointer rounded-xl border px-2 py-2 text-center transition-colors disabled:cursor-not-allowed disabled:opacity-50",
                        format === f.value
                          ? "border-brand-500 bg-brand-50 ring-1 ring-brand-500"
                          : "border-slate-200 bg-white hover:border-slate-300",
                      )}
                    >
                      <p className="text-xs font-semibold text-slate-800">{f.label}</p>
                      <p className="mt-0.5 text-[10px] leading-tight text-slate-500">{f.hint}</p>
                    </button>
                  );
                })}
              </div>
              {format === "png" && (
                <p className="mt-2 text-[11px] leading-relaxed text-slate-400">
                  PNG là định dạng không mất dữ liệu: thanh chất lượng không áp dụng, muốn giảm mạnh dung lượng hãy chọn JPG hoặc WebP.
                </p>
              )}
              {format === "webp" && (
                <p className="mt-2 text-[11px] leading-relaxed text-slate-400">
                  WebP lossy: nhẹ hơn JPG 25–35%, phù hợp đăng web / gửi Zalo. Ảnh trong suốt được giữ nguyên alpha.
                </p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Chất lượng &amp; kích thước</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 pt-3">
              <div className={cn(format === "png" && "opacity-50")}>
                <div className="mb-1.5 flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-500">Chất lượng {format === "png" ? "(không áp dụng cho PNG)" : ""}</span>
                  <span className="tabular-nums font-medium text-slate-700">{quality}</span>
                </div>
                <Slider
                  min={10}
                  max={100}
                  step={5}
                  value={quality}
                  disabled={working || format === "png"}
                  onChange={(e) => setQuality(Number(e.target.value))}
                />
                <div className="mt-1 flex justify-between text-[10px] text-slate-400">
                  <span>Nhẹ hơn</span>
                  <span>Nét hơn</span>
                </div>
              </div>

              <div>
                <p className="mb-1.5 text-xs font-medium text-slate-500">Cạnh dài tối đa</p>
                <div className="grid grid-cols-3 gap-1.5">
                  {MAX_EDGE_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      disabled={working}
                      onClick={() => {
                        setMaxEdge(opt.value);
                        setCustomEdge("");
                      }}
                      className={cn(
                        "cursor-pointer rounded-lg border px-2 py-1.5 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-60",
                        customEdge === "" && maxEdge === opt.value
                          ? "border-brand-500 bg-brand-50 text-brand-800 ring-1 ring-brand-500"
                          : "border-slate-200 bg-white text-slate-600 hover:border-slate-300",
                      )}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                <div className="mt-2 flex items-center gap-2">
                  <label htmlFor="custom-edge" className="shrink-0 text-xs text-slate-500">
                    Hoặc tự nhập
                  </label>
                  <div
                    className={cn(
                      "flex h-8 min-w-0 flex-1 items-center rounded-lg border bg-white px-2.5 transition-colors focus-within:ring-2",
                      customOutOfRange
                        ? "border-amber-400 focus-within:border-amber-500 focus-within:ring-amber-100"
                        : customEdge !== ""
                          ? "border-brand-500 ring-1 ring-brand-500"
                          : "border-slate-200 focus-within:border-brand-400 focus-within:ring-brand-100",
                    )}
                  >
                    <input
                      id="custom-edge"
                      type="text"
                      inputMode="numeric"
                      autoComplete="off"
                      disabled={working}
                      value={customEdge}
                      onChange={(e) => setCustomEdge(e.target.value.replace(/[^\d]/g, "").slice(0, 5))}
                      placeholder="VD: 1600"
                      aria-label="Cạnh dài tối đa tự nhập (px)"
                      className="w-full min-w-0 bg-transparent text-sm tabular-nums text-slate-800 outline-none placeholder:text-slate-400 disabled:cursor-not-allowed"
                    />
                    <span className="ml-1 shrink-0 text-xs text-slate-400">px</span>
                  </div>
                  {customEdge !== "" && !working && (
                    <button
                      type="button"
                      onClick={() => setCustomEdge("")}
                      className="shrink-0 cursor-pointer text-[11px] font-medium text-slate-400 transition-colors hover:text-slate-700"
                      title="Bỏ giá trị tự nhập, quay lại dùng nút preset"
                    >
                      Xóa
                    </button>
                  )}
                </div>

                {customOutOfRange ? (
                  <p className="mt-1.5 text-[11px] leading-relaxed text-amber-700">
                    Chỉ nhận từ {MAX_EDGE_MIN} đến {MAX_EDGE_MAX} px — đang dùng{" "}
                    <span className="font-medium tabular-nums">{effectiveMaxEdge} px</span>. Nhập 0 để giữ nguyên kích thước gốc.
                  </p>
                ) : (
                  <p className="mt-1.5 text-[11px] leading-relaxed text-slate-400">
                    {effectiveMaxEdge === 0
                      ? "Giữ nguyên kích thước gốc, chỉ nén chất lượng."
                      : `Ảnh nào có cạnh dài hơn ${effectiveMaxEdge} px sẽ được thu nhỏ về tối đa ${effectiveMaxEdge} px (giữ đúng tỷ lệ).`}
                    {customEdge !== "" && effectiveMaxEdge > 0 && " Nhập 0 để giữ nguyên kích thước gốc."}
                  </p>
                )}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Nơi lưu file</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2.5 pt-3">
              <label className="flex cursor-pointer items-start gap-2.5 text-sm">
                <input
                  type="radio"
                  name="output-mode"
                  className="mt-0.5 accent-brand-600"
                  checked={outputMode === "next-to"}
                  disabled={working}
                  onChange={() => setOutputMode("next-to")}
                />
                <span>
                  <span className="block text-slate-700">Cạnh file gốc</span>
                  <span className="block text-xs text-slate-400">Thêm hậu tố {IMAGE_SUFFIX}, không bao giờ ghi đè ảnh gốc.</span>
                </span>
              </label>
              <label className="flex cursor-pointer items-start gap-2.5 text-sm">
                <input
                  type="radio"
                  name="output-mode"
                  className="mt-0.5 accent-brand-600"
                  checked={outputMode === "custom"}
                  disabled={working}
                  onChange={() => setOutputMode("custom")}
                />
                <span className="min-w-0 flex-1">
                  <span className="block text-slate-700">Thư mục khác</span>
                  <span className="block truncate text-xs text-slate-400" title={outputDir ?? undefined}>
                    {outputDir ?? "Chưa chọn thư mục"}
                  </span>
                </span>
              </label>
              {outputMode === "custom" && (
                <Button variant="outline" size="sm" onClick={pickOutputFolder} disabled={working}>
                  <FolderOpen className="h-3.5 w-3.5" /> Chọn thư mục…
                </Button>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardContent className="space-y-3 pt-5">
              {busy ? (
                <>
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs text-slate-600">
                      <span className="min-w-0 truncate pr-2 font-medium" title={busy.current}>
                        {cancelling ? "Đang hủy…" : busy.current ? `Đang xử lý: ${busy.current}` : "Đang chuẩn bị…"}
                      </span>
                      <span className="shrink-0 tabular-nums">
                        {busy.done}/{busy.total}
                      </span>
                    </div>
                    <Progress value={progressPct} />
                    <div className="flex justify-between text-[11px] tabular-nums text-slate-400">
                      <span>
                        {formatBytes(busy.originalBytes)} → {formatBytes(busy.outputBytes)}
                      </span>
                      {busy.failed > 0 && <span className="text-amber-600">{busy.failed} ảnh lỗi</span>}
                    </div>
                  </div>
                  <Button variant="outline" className="w-full" onClick={cancel} disabled={cancelling}>
                    <X className="h-4 w-4" /> {cancelling ? "Đang hủy…" : "Hủy"}
                  </Button>
                </>
              ) : (
                <Button className="h-11 w-full text-[15px]" disabled={entries.length === 0 || scanning} onClick={start}>
                  <Play className="h-4 w-4" />
                  Nén &amp; chuyển {entries.length > 0 ? `${entries.length} ảnh` : "ảnh"}
                </Button>
              )}
              <p className="flex items-start gap-1.5 text-[11px] leading-relaxed text-slate-400">
                <ShieldCheck className="mt-px h-3.5 w-3.5 shrink-0" />
                Ảnh được xử lý song song bằng Rust (Rayon) trên máy bạn. EXIF/GPS bị loại bỏ khi ghi lại ảnh; ảnh có nền trong suốt
                khi xuất JPG sẽ được đặt trên nền trắng.
              </p>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
