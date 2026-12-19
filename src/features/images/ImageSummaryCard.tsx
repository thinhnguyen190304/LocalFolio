import { FolderOpen } from "lucide-react";
import { Button } from "../../components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../../components/ui/card";
import type { JobSummary } from "../../lib/ipc";
import { baseName } from "../../lib/names";
import { cn, formatBytes, formatDuration } from "../../lib/utils";

export type ImageSummaryCardProps = {
  summary: JobSummary;
  /** Người dùng đã đổi thiết lập / danh sách ảnh sau lần chạy này hay chưa. */
  settingsChanged: boolean;
  revealTarget: string | null;
  onOpenFolder: () => void;
};

/** Thẻ kết quả sau khi chạy job nén ảnh: tổng trước/sau, % tiết kiệm, bảng chi tiết từng ảnh, danh sách lỗi. */
export function ImageSummaryCard({ summary, settingsChanged, revealTarget, onOpenFolder }: ImageSummaryCardProps) {
  const savedRatio = summary.originalBytes > 0 ? 1 - summary.outputBytes / summary.originalBytes : 0;

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          {summary.cancelled ? "Đã hủy giữa chừng" : summary.failed > 0 ? "Hoàn tất (có ảnh lỗi)" : "Hoàn tất"}
        </CardTitle>
        <CardDescription>
          {summary.succeeded}/{summary.total} ảnh xử lý thành công · {formatDuration(summary.durationMs)}
          {summary.cancelled ? " · đã dừng theo yêu cầu" : ""}
        </CardDescription>
        {settingsChanged && (
          <p className="mt-1 rounded-lg bg-amber-50 px-2.5 py-1.5 text-[11px] leading-relaxed text-amber-800 ring-1 ring-amber-200">
            Bạn đã đổi cài đặt hoặc danh sách ảnh sau lần chạy này — bấm <span className="font-semibold">“Nén &amp; chuyển”</span> để
            chạy lại với thiết lập mới.
          </p>
        )}
      </CardHeader>
      <CardContent className="space-y-4 pt-2">
        <div className="grid grid-cols-3 gap-2.5">
          <div className="rounded-xl bg-slate-50 px-3 py-2.5">
            <p className="text-[11px] text-slate-500">Trước</p>
            <p className="mt-0.5 text-sm font-semibold tabular-nums text-slate-800">{formatBytes(summary.originalBytes)}</p>
          </div>
          <div className="rounded-xl bg-slate-50 px-3 py-2.5">
            <p className="text-[11px] text-slate-500">Sau</p>
            <p className="mt-0.5 text-sm font-semibold tabular-nums text-slate-800">{formatBytes(summary.outputBytes)}</p>
          </div>
          <div className={cn("rounded-xl px-3 py-2.5", savedRatio >= 0 ? "bg-emerald-50" : "bg-amber-50")}>
            <p className={cn("text-[11px]", savedRatio >= 0 ? "text-emerald-700" : "text-amber-700")}>
              {savedRatio >= 0 ? "Tiết kiệm" : "Tăng thêm"}
            </p>
            <p className={cn("mt-0.5 text-sm font-semibold tabular-nums", savedRatio >= 0 ? "text-emerald-800" : "text-amber-800")}>
              {Math.abs(Math.round(savedRatio * 100))}%
            </p>
          </div>
        </div>

        {revealTarget && (
          <Button variant="outline" size="sm" onClick={onOpenFolder}>
            <FolderOpen className="h-3.5 w-3.5" /> Mở thư mục chứa file
          </Button>
        )}

        {summary.outputs.length > 0 && (
          <div>
            <p className="mb-1.5 text-xs font-medium text-slate-500">
              Chi tiết từng ảnh đã xử lý ({summary.outputs.length}) — bấm “Mở thư mục chứa file” để xem file thật
            </p>
            <div className="thin-scroll max-h-64 divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200 bg-white">
              {summary.outputs.map((o) => {
                const ratio = o.before > 0 ? 1 - o.after / o.before : 0;
                const resized = o.beforeWidth !== o.afterWidth || o.beforeHeight !== o.afterHeight;
                const pct = Math.abs(Math.round(ratio * 100));
                return (
                  <div key={o.output} className="flex items-center gap-3 px-3 py-2 text-xs">
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium text-slate-700" title={o.output}>
                        {baseName(o.output)}
                      </p>
                      <p className="text-[11px] tabular-nums text-slate-400">
                        {o.afterWidth > 0
                          ? resized
                            ? `${o.beforeWidth}×${o.beforeHeight} → ${o.afterWidth}×${o.afterHeight} px`
                            : `${o.afterWidth}×${o.afterHeight} px (giữ nguyên kích thước)`
                          : "—"}
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="whitespace-nowrap tabular-nums text-slate-600">
                        {formatBytes(o.before)} → {formatBytes(o.after)}
                      </p>
                      <p className={cn("text-[11px] font-medium tabular-nums", ratio >= 0 ? "text-emerald-700" : "text-amber-700")}>
                        {ratio >= 0 ? "Giảm" : "Tăng"} {pct}%
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {summary.errors.length > 0 && (
          <details className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
            <summary className="cursor-pointer select-none font-medium">
              {summary.errors.length} file không xử lý được — xem chi tiết
            </summary>
            <ul className="thin-scroll mt-2 max-h-40 space-y-1.5 overflow-y-auto pr-1">
              {summary.errors.map((er) => (
                <li key={er.file} className="break-words">
                  <span className="font-medium">{baseName(er.file)}</span>: {er.message}
                </li>
              ))}
            </ul>
          </details>
        )}
      </CardContent>
    </Card>
  );
}
