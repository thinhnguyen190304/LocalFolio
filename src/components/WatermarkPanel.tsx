import { RotateCcw } from "lucide-react";
import { WATERMARK_DEFAULT, type WatermarkSpec } from "../lib/cardLayout";
import { cn } from "../lib/utils";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "./ui/card";
import { Slider } from "./ui/slider";

const PRESET_TEXTS = [
  "Chỉ dùng để nộp hồ sơ – không sử dụng cho mục đích khác",
  "Bản sao chỉ dùng để đối chiếu hồ sơ",
  "Sao y chỉ dùng cho mục đích xác minh",
];

export type WatermarkPanelProps = {
  value: WatermarkSpec;
  onChange: (next: WatermarkSpec) => void;
  /** Tiền tố id cho textarea + data attribute để không trùng giữa các tab đang mount (mặc định "wm"). */
  idPrefix?: string;
  title?: string;
  description?: string;
};

/**
 * Thẻ cấu hình watermark chữ mờ dùng chung cho cả 3 tính năng xuất PDF
 * (Ghép 2 mặt A4, Chỉnh trang PDF, Sửa chữ PDF): bật/tắt + nội dung + cỡ chữ + độ đậm + góc nghiêng.
 */
export function WatermarkPanel({
  value,
  onChange,
  idPrefix = "wm",
  title = "Watermark chữ mờ",
  description = "Đóng chéo giữa trang, dùng font tiếng Việt nhúng sẵn.",
}: WatermarkPanelProps) {
  const update = <K extends keyof WatermarkSpec>(key: K, next: WatermarkSpec[K]) => onChange({ ...value, [key]: next });

  return (
    <Card data-watermark-panel={idPrefix}>
      <CardHeader className="flex-row items-start justify-between">
        <div>
          <CardTitle>{title}</CardTitle>
          <CardDescription>{description}</CardDescription>
        </div>
        <label className="relative mt-0.5 inline-flex cursor-pointer items-center">
          <input
            type="checkbox"
            data-wm-enabled
            aria-label="Bật watermark"
            className="peer sr-only"
            checked={value.enabled}
            onChange={(e) => update("enabled", e.target.checked)}
          />
          <span className="h-5 w-9 rounded-full bg-slate-300 transition-colors peer-checked:bg-brand-600" />
          <span className="absolute left-0.5 h-4 w-4 rounded-full bg-white shadow transition-transform peer-checked:translate-x-4" />
        </label>
      </CardHeader>
      <CardContent className={cn("space-y-4 pt-3", !value.enabled && "pointer-events-none opacity-45")}>
        <div>
          <label className="mb-1.5 block text-xs font-medium text-slate-500" htmlFor={`${idPrefix}-text`}>
            Nội dung
          </label>
          <textarea
            id={`${idPrefix}-text`}
            rows={2}
            maxLength={180}
            value={value.text}
            onChange={(e) => update("text", e.target.value)}
            placeholder="Ví dụ: Chỉ dùng để nộp hồ sơ…"
            className="w-full resize-none rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm leading-relaxed text-slate-800 outline-none transition-colors placeholder:text-slate-400 focus:border-brand-400 focus:ring-2 focus:ring-brand-100"
          />
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {PRESET_TEXTS.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => update("text", t)}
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
              <span className="tabular-nums text-slate-600">{value.fontSizeMm.toFixed(1)} mm</span>
            </div>
            <Slider min={4} max={14} step={0.5} value={value.fontSizeMm} onChange={(e) => update("fontSizeMm", Number(e.target.value))} />
          </div>
          <div>
            <div className="mb-1 flex items-center justify-between text-xs">
              <span className="font-medium text-slate-500">Độ đậm</span>
              <span className="tabular-nums text-slate-600">{Math.round(value.opacity * 100)}%</span>
            </div>
            <Slider min={0.05} max={0.4} step={0.01} value={value.opacity} onChange={(e) => update("opacity", Number(e.target.value))} />
          </div>
          <div>
            <div className="mb-1 flex items-center justify-between text-xs">
              <span className="font-medium text-slate-500">Góc nghiêng</span>
              <span className="tabular-nums text-slate-600">{value.angleDeg}°</span>
            </div>
            <Slider min={0} max={60} step={5} value={value.angleDeg} onChange={(e) => update("angleDeg", Number(e.target.value))} />
          </div>
        </div>

        <button
          type="button"
          onClick={() => onChange({ ...WATERMARK_DEFAULT })}
          className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-slate-500 transition-colors hover:text-brand-700"
        >
          <RotateCcw className="h-3.5 w-3.5" /> Đặt lại mặc định
        </button>
      </CardContent>
    </Card>
  );
}
