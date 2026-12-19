import { useState } from "react";
import { AlertTriangle, Check, Copy, X } from "lucide-react";
import { errorDetailText, type ErrorInfo } from "../../lib/errors";
import { cn } from "../../lib/utils";
import { Button } from "./button";

export function ErrorBox({
  info,
  onDismiss,
  className,
}: {
  info: ErrorInfo;
  onDismiss?: () => void;
  className?: string;
}) {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(errorDetailText(info));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // clipboard có thể bị chặn — người dùng vẫn xem được chi tiết bên dưới
    }
  };

  return (
    <div
      role="alert"
      className={cn("rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800", className)}
    >
      <div className="flex items-start gap-3">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
        <div className="min-w-0 flex-1">
          <p className="font-medium leading-snug">{info.message}</p>
          {info.detail && (
            <details className="mt-1 text-xs text-rose-700/90">
              <summary className="cursor-pointer select-none">Chi tiết kỹ thuật</summary>
              <pre className="mt-1 max-h-36 overflow-auto whitespace-pre-wrap break-all rounded-lg bg-white/60 p-2 font-mono text-[11px] leading-relaxed">
                {info.detail}
              </pre>
            </details>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {info.detail && (
            <Button variant="ghost" size="sm" onClick={copy} className="text-rose-800 hover:bg-rose-100">
              {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? "Đã chép" : "Sao chép chi tiết"}
            </Button>
          )}
          {onDismiss && (
            <button
              type="button"
              onClick={onDismiss}
              className="cursor-pointer rounded-md p-1.5 text-rose-700/70 transition-colors hover:bg-rose-100 hover:text-rose-900"
              aria-label="Đóng thông báo lỗi"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
