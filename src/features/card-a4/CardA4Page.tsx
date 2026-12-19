import { useCallback, useEffect, useMemo, useState } from "react";
import {
  FileDown,
  IdCard,
  ImagePlus,
  Loader2,
  RotateCcw,
  ShieldCheck,
  Trash2,
  Upload,
} from "lucide-react";
import { PageHeader } from "../../components/PageHeader";
import { OutputCard } from "../../components/OutputCard";
import { PdfPreviewDialog } from "../../components/PdfPreviewDialog";
import { Button } from "../../components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../../components/ui/card";
import { ErrorBox } from "../../components/ui/error-box";
import { Slider } from "../../components/ui/slider";
import { useToast } from "../../components/ui/toast";
import {
  CARD_PRESETS,
  WATERMARK_DEFAULT,
  cardPlacements,
  computeWatermarkLayout,
  type CardPresetId,
  type WatermarkSpec,
} from "../../lib/cardLayout";
import { buildCardPdf } from "../../lib/cardPdf";
import { useTauriDragDrop } from "../../lib/dragDrop";
import { toErrorInfo, type ErrorInfo } from "../../lib/errors";
import { ensureFonts } from "../../lib/fonts";
import { pickFiles, writeFile } from "../../lib/ipc";
import { baseName, extOf } from "../../lib/names";
import { normalizeImageFile, type NormalizedImage } from "../../lib/normalizeImage";
import { pickPdfSaveTarget } from "../../lib/pdf/pdfExport";
import { cn, formatBytes } from "../../lib/utils";
import { CardPreview } from "./CardPreview";

const IMAGE_EXT = ["jpg", "jpeg", "png", "webp", "bmp", "gif"];
const IMAGE_FILTER = { name: "Ảnh", extensions: IMAGE_EXT };

type Slot = "front" | "back";

export function CardA4Page({ active }: { active: boolean }) {
  const { toast } = useToast();
  const [front, setFront] = useState<NormalizedImage | null>(null);
  const [back, setBack] = useState<NormalizedImage | null>(null);
  const [preset, setPreset] = useState<CardPresetId>("stacked");
  const [watermark, setWatermark] = useState<WatermarkSpec>(WATERMARK_DEFAULT);
  const [busySlot, setBusySlot] = useState<Slot | null>(null);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<ErrorInfo | null>(null);
  const [result, setResult] = useState<{ path: string; size: number; bytes: Uint8Array } | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  // `fontsReady` chỉ dùng để ép render lại khi font đo chữ nạp xong (để watermark căn đúng theo metrics thật).
  const [, setFontsReady] = useState(false);

  useEffect(() => {
    let alive = true;
    ensureFonts()
      .then(() => {
        if (alive) setFontsReady(true);
      })
      .catch((e) => {
        if (alive) setError(toErrorInfo(e));
      });
    return () => {
      alive = false;
    };
  }, []);

  /** Gán ảnh cho mặt trước / mặt sau, thu hồi URL xem trước của ảnh cũ (nếu có). */
  const setSlot = useCallback((slot: Slot, next: NormalizedImage | null) => {
    const swap = (prev: NormalizedImage | null) => {
      if (prev) URL.revokeObjectURL(prev.previewUrl);
      return next;
    };
    if (slot === "front") setFront(swap);
    else setBack(swap);
  }, []);

  const loadInto = useCallback(
    async (slot: Slot, path: string): Promise<boolean> => {
      setError(null);
      setBusySlot(slot);
      try {
        setSlot(slot, await normalizeImageFile(path));
        return true;
      } catch (e) {
        setError(toErrorInfo(e));
        return false;
      } finally {
        setBusySlot(null);
      }
    },
    [setSlot],
  );

  const clearSlot = (slot: Slot) => setSlot(slot, null);

  const pickForSlot = useCallback(
    async (slot: Slot) => {
      const paths = await pickFiles({ title: slot === "front" ? "Chọn ảnh mặt trước" : "Chọn ảnh mặt sau", filters: [IMAGE_FILTER] });
      if (paths[0]) await loadInto(slot, paths[0]);
    },
    [loadInto],
  );

  const handleDrop = useCallback(
    async (paths: string[]) => {
      const images = paths.filter((p) => IMAGE_EXT.includes(extOf(p)));
      if (images.length === 0) {
        toast({
          variant: "error",
          title: "Chỉ nhận file ảnh",
          description: "Hãy thả ảnh JPG, PNG, WebP, BMP hoặc GIF (mỗi lần 1–2 ảnh).",
        });
        return;
      }
      if (images.length === 1) {
        const slot: Slot = !front ? "front" : "back";
        await loadInto(slot, images[0]);
      } else {
        const okFront = await loadInto("front", images[0]);
        if (okFront) await loadInto("back", images[1]);
      }
    },
    [front, loadInto, toast],
  );

  const isDragging = useTauriDragDrop(active, handleDrop);

  const placements = useMemo(() => cardPlacements(preset), [preset]);
  const wmLayout = useMemo(() => {
    if (!watermark.enabled || !watermark.text.trim()) return null;
    return computeWatermarkLayout(watermark);
  }, [watermark]);

  const updateWm = <K extends keyof WatermarkSpec>(key: K, value: WatermarkSpec[K]) => {
    setWatermark((prev) => ({ ...prev, [key]: value }));
  };

  const handleExport = async () => {
    if (!front || !back) return;
    setError(null);
    setExporting(true);
    try {
      const bytes = await buildCardPdf({
        front: { bytes: front.bytes, width: front.width, height: front.height },
        back: { bytes: back.bytes, width: back.width, height: back.height },
        preset,
        watermark,
      });
      const target = await pickPdfSaveTarget({
        dialogTitle: "Lưu file PDF ghép A4",
        sourcePath: front.path,
        suffix: "_ghep-A4",
      });
      if (!target) return;
      const written = await writeFile(target, bytes);
      setResult({ path: written.path, size: written.size, bytes });
      toast({ variant: "success", title: "Đã xuất PDF", description: baseName(written.path) });
    } catch (e) {
      setError(toErrorInfo(e));
    } finally {
      setExporting(false);
    }
  };

  const slots: { slot: Slot; label: string; image: NormalizedImage | null }[] = [
    { slot: "front", label: "Mặt trước", image: front },
    { slot: "back", label: "Mặt sau", image: back },
  ];

  return (
    <div className="mx-auto max-w-6xl px-8 py-7">
      <PageHeader
        icon={IdCard}
        title="Ghép 2 mặt giấy tờ lên A4"
        description="Chọn ảnh mặt trước và mặt sau của CCCD, BHYT, bằng lái… Tool tự căn đúng kích thước thẻ trên khổ A4, kèm chữ mờ chéo để tránh dùng sai mục đích."
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px] xl:grid-cols-[minmax(0,1fr)_400px]">
        <div className="space-y-5">
          <div className="grid grid-cols-2 gap-4">
            {slots.map(({ slot, label, image }) => (
              <div key={slot} className="min-w-0">
                <p className="mb-1.5 text-xs font-medium text-slate-500">{label}</p>
                {image ? (
                  <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
                    <div className="flex h-40 items-center justify-center bg-slate-100/70 p-2">
                      <img src={image.previewUrl} alt={label} className="max-h-full max-w-full rounded-lg object-contain shadow-sm" />
                    </div>
                    <div className="flex items-center justify-between gap-2 px-3 py-2.5">
                      <div className="min-w-0">
                        <p className="truncate text-xs font-medium text-slate-700" title={image.name}>
                          {image.name}
                        </p>
                        <p className="text-[11px] text-slate-400">
                          {image.width}×{image.height}px · {formatBytes(image.bytes.byteLength)}
                        </p>
                      </div>
                      <div className="flex shrink-0 gap-1">
                        <Button variant="ghost" size="icon-sm" title="Đổi ảnh" onClick={() => pickForSlot(slot)}>
                          <Upload className="h-3.5 w-3.5" />
                        </Button>
                        <Button variant="ghost" size="icon-sm" title="Xóa ảnh" onClick={() => clearSlot(slot)}>
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => pickForSlot(slot)}
                    disabled={busySlot !== null}
                    className={cn(
                      "flex h-[204px] w-full cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-slate-300 bg-white/70 text-slate-500 transition-colors hover:border-brand-400 hover:bg-brand-50/50 hover:text-brand-700 disabled:cursor-wait disabled:opacity-70",
                      isDragging && "border-brand-500 bg-brand-50 text-brand-700",
                    )}
                  >
                    {busySlot === slot ? (
                      <Loader2 className="h-6 w-6 animate-spin text-brand-600" />
                    ) : (
                      <ImagePlus className="h-6 w-6" />
                    )}
                    <span className="text-sm font-medium">
                      {busySlot === slot ? "Đang xử lý ảnh…" : "Kéo ảnh vào đây hoặc bấm để chọn"}
                    </span>
                    <span className="text-xs text-slate-400">JPG · PNG · WebP · BMP · GIF</span>
                  </button>
                )}
              </div>
            ))}
          </div>

          {error && <ErrorBox info={error} onDismiss={() => setError(null)} />}

          <Card className="overflow-hidden">
            <CardHeader className="flex-row items-center justify-between pb-1">
              <div>
                <CardTitle>Xem trước trang A4</CardTitle>
                <CardDescription>Toạ độ mm dùng chung với file PDF nên bản in khớp đúng những gì bạn thấy.</CardDescription>
              </div>
            </CardHeader>
            <CardContent className="pt-3">
              <div className="mx-auto w-full max-w-[430px]">
                <CardPreview placements={placements} front={front} back={back} wmLayout={wmLayout} isDragging={isDragging} />
                <p className="mt-2.5 text-center text-xs text-slate-400">
                  Khổ A4 · 210 × 297 mm · Ảnh chụp cắt sát mép thẻ cho bản in đẹp nhất
                </p>
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="space-y-5">
          <Card>
            <CardHeader>
              <CardTitle>Bố cục trên trang A4</CardTitle>
              <CardDescription>Kích thước thẻ CCCD/BHYT/bằng lái PET: 85,6 × 53,98 mm.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2 pt-3">
              {CARD_PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setPreset(p.id)}
                  className={cn(
                    "flex w-full cursor-pointer items-center justify-between rounded-xl border px-3.5 py-2.5 text-left transition-colors",
                    preset === p.id
                      ? "border-brand-500 bg-brand-50/70 ring-1 ring-brand-500"
                      : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50",
                  )}
                >
                  <div>
                    <p className="text-sm font-medium text-slate-800">{p.label}</p>
                    <p className="text-xs text-slate-500">{p.hint}</p>
                  </div>
                  <span
                    className={cn(
                      "h-4 w-4 shrink-0 rounded-full border-2",
                      preset === p.id ? "border-brand-600 bg-brand-600 ring-2 ring-white ring-inset" : "border-slate-300",
                    )}
                  />
                </button>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex-row items-start justify-between">
              <div>
                <CardTitle>Watermark chữ mờ</CardTitle>
                <CardDescription>Đóng chéo giữa trang, dùng font tiếng Việt nhúng sẵn.</CardDescription>
              </div>
              <label className="relative mt-0.5 inline-flex cursor-pointer items-center">
                <input
                  type="checkbox"
                  className="peer sr-only"
                  checked={watermark.enabled}
                  onChange={(e) => updateWm("enabled", e.target.checked)}
                />
                <span className="h-5 w-9 rounded-full bg-slate-300 transition-colors peer-checked:bg-brand-600" />
                <span className="absolute left-0.5 h-4 w-4 rounded-full bg-white shadow transition-transform peer-checked:translate-x-4" />
              </label>
            </CardHeader>
            <CardContent className={cn("space-y-4 pt-3", !watermark.enabled && "pointer-events-none opacity-45")}>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-500" htmlFor="wm-text">
                  Nội dung
                </label>
                <textarea
                  id="wm-text"
                  rows={2}
                  maxLength={180}
                  value={watermark.text}
                  onChange={(e) => updateWm("text", e.target.value)}
                  placeholder="Ví dụ: Chỉ dùng để nộp hồ sơ…"
                  className="w-full resize-none rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm leading-relaxed text-slate-800 outline-none transition-colors placeholder:text-slate-400 focus:border-brand-400 focus:ring-2 focus:ring-brand-100"
                />
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {[
                    "Chỉ dùng để nộp hồ sơ – không sử dụng cho mục đích khác",
                    "Bản sao chỉ dùng để đối chiếu hồ sơ",
                    "Sao y chỉ dùng cho mục đích xác minh",
                  ].map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => updateWm("text", t)}
                      className="cursor-pointer rounded-full border border-slate-200 px-2.5 py-0.5 text-[11px] text-slate-500 transition-colors hover:border-brand-300 hover:bg-brand-50 hover:text-brand-700"
                    >
                      {t.length > 34 ? `${t.slice(0, 34)}…` : t}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-3">
                <div>
                  <div className="mb-1 flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-500">Cỡ chữ</span>
                    <span className="tabular-nums text-slate-600">{watermark.fontSizeMm.toFixed(1)} mm</span>
                  </div>
                  <Slider min={4} max={14} step={0.5} value={watermark.fontSizeMm} onChange={(e) => updateWm("fontSizeMm", Number(e.target.value))} />
                </div>
                <div>
                  <div className="mb-1 flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-500">Độ đậm</span>
                    <span className="tabular-nums text-slate-600">{Math.round(watermark.opacity * 100)}%</span>
                  </div>
                  <Slider min={0.05} max={0.4} step={0.01} value={watermark.opacity} onChange={(e) => updateWm("opacity", Number(e.target.value))} />
                </div>
                <div>
                  <div className="mb-1 flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-500">Góc nghiêng</span>
                    <span className="tabular-nums text-slate-600">{watermark.angleDeg}°</span>
                  </div>
                  <Slider min={0} max={60} step={5} value={watermark.angleDeg} onChange={(e) => updateWm("angleDeg", Number(e.target.value))} />
                </div>
              </div>

              <button
                type="button"
                onClick={() => setWatermark(WATERMARK_DEFAULT)}
                className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-slate-500 transition-colors hover:text-brand-700"
              >
                <RotateCcw className="h-3.5 w-3.5" /> Đặt lại mặc định
              </button>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="space-y-3 pt-5">
              <Button className="h-11 w-full text-[15px]" disabled={!front || !back || exporting} onClick={handleExport}>
                {exporting ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileDown className="h-4 w-4" />}
                {exporting ? "Đang tạo PDF…" : "Xuất PDF A4"}
              </Button>
              {(!front || !back) && (
                <p className="text-center text-xs text-slate-400">
                  {front || back ? "Chọn nốt mặt còn lại để xuất file." : "Chọn đủ 2 ảnh (mặt trước và mặt sau) để xuất file."}
                </p>
              )}
              <p className="flex items-start gap-1.5 text-[11px] leading-relaxed text-slate-400">
                <ShieldCheck className="mt-px h-3.5 w-3.5 shrink-0" />
                File luôn được lưu thành file mới, không bao giờ ghi đè ảnh gốc. Mọi bước xử lý diễn ra trên máy bạn.
              </p>
            </CardContent>
          </Card>

          {result && (
            <OutputCard
              path={result.path}
              meta={`PDF 1 trang · ${formatBytes(result.size)}`}
              note="Ảnh gốc vẫn giữ nguyên trên máy."
              onPreview={() => setPreviewOpen(true)}
            />
          )}
        </div>
      </div>

      <PdfPreviewDialog
        open={previewOpen}
        onOpenChange={setPreviewOpen}
        data={result?.bytes ?? null}
        description="Đây chính là file PDF sẽ in ra — kiểm tra vị trí thẻ, watermark và dấu tiếng Việt trước khi in."
      />
    </div>
  );
}
