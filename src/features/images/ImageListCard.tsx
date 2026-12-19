import { AlertTriangle, FileImage, Loader2, X } from "lucide-react";
import { Card, CardDescription, CardHeader, CardTitle } from "../../components/ui/card";
import type { ImageEntry } from "../../lib/ipc";
import { dirOf } from "../../lib/names";
import { formatBytes } from "../../lib/utils";

export type ImageListCardProps = {
  entries: ImageEntry[];
  rootLabel: string | null;
  scanning: boolean;
  totalInput: number;
  effectiveMaxEdge: number;
  willResizeCount: number;
  unsupportedCount: number;
  working: boolean;
  onRemove: (path: string) => void;
};

/** Thẻ danh sách ảnh đã thêm: tổng dung lượng, số ảnh sẽ thu nhỏ, kích thước px từng ảnh, nút bỏ khỏi danh sách. */
export function ImageListCard({
  entries,
  rootLabel,
  scanning,
  totalInput,
  effectiveMaxEdge,
  willResizeCount,
  unsupportedCount,
  working,
  onRemove,
}: ImageListCardProps) {
  return (
    <Card className="overflow-hidden">
      <CardHeader className="flex-row items-center justify-between border-b border-slate-100 pb-3">
        <div>
          <CardTitle>
            {entries.length} ảnh {rootLabel ? <span className="font-normal text-slate-400">· {rootLabel}</span> : null}
          </CardTitle>
          <CardDescription>
            Tổng {formatBytes(totalInput)}
            {effectiveMaxEdge > 0
              ? ` · ${willResizeCount} ảnh sẽ thu nhỏ về tối đa ${effectiveMaxEdge} px`
              : " · giữ nguyên kích thước gốc"}
            {unsupportedCount > 0 && (
              <span className="text-amber-700"> · {unsupportedCount} ảnh HEIC chưa hỗ trợ (sẽ báo lỗi khi chạy)</span>
            )}
          </CardDescription>
        </div>
        {scanning && <Loader2 className="h-4 w-4 animate-spin text-brand-600" />}
      </CardHeader>
      <div className="thin-scroll max-h-[420px] overflow-y-auto">
        {entries.map((e) => (
          <div key={e.path} className="flex items-center gap-3 border-b border-slate-50 px-5 py-2.5 last:border-b-0">
            {e.supported ? (
              <FileImage className="h-4 w-4 shrink-0 text-brand-500" />
            ) : (
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-500" />
            )}
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm text-slate-700" title={e.path}>
                {e.name}
              </p>
              <p className="truncate text-[11px] text-slate-400" title={dirOf(e.path)}>
                {e.supported ? dirOf(e.path) : "HEIC/HEIF chưa được hỗ trợ — hãy chuyển sang JPG trước"}
              </p>
            </div>
            <div className="shrink-0 text-right">
              {e.supported && e.width > 0 && (
                <p className="text-[11px] tabular-nums text-slate-500">
                  {e.width}×{e.height}
                </p>
              )}
              <p className="text-xs tabular-nums text-slate-400">{formatBytes(e.size)}</p>
            </div>
            <button
              type="button"
              onClick={() => onRemove(e.path)}
              disabled={working}
              className="shrink-0 cursor-pointer rounded-md p-1.5 text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600 disabled:cursor-not-allowed disabled:opacity-40"
              title="Bỏ khỏi danh sách"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
      </div>
    </Card>
  );
}
