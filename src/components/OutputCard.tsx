import { CheckCircle2, Eye, FolderOpen } from "lucide-react";
import { Button } from "./ui/button";
import { revealInDir } from "../lib/ipc";
import { useToast } from "./ui/toast";
import { toErrorInfo } from "../lib/errors";

export function OutputCard({
  title = "Đã xuất xong",
  path,
  meta,
  note,
  onPreview,
  previewLabel = "Xem thử file PDF xuất",
}: {
  title?: string;
  path: string;
  meta?: string;
  note?: string;
  onPreview?: () => void;
  previewLabel?: string;
}) {
  const { toast } = useToast();

  const openFolder = async () => {
    try {
      await revealInDir(path);
    } catch (e) {
      const info = toErrorInfo(e);
      toast({ variant: "error", title: "Không mở được thư mục", description: info.message });
    }
  };

  return (
    <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4">
      <div className="flex items-start gap-3">
        <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-emerald-900">{title}</p>
          <p className="mt-0.5 break-all text-xs leading-relaxed text-emerald-900/80">{path}</p>
          {meta && <p className="mt-1 text-xs text-emerald-800/80">{meta}</p>}
          {note && <p className="mt-1 text-xs leading-relaxed text-emerald-800/70">{note}</p>}
        </div>
      </div>
      <div className="mt-3 flex flex-wrap gap-2 pl-8">
        {onPreview && (
          <Button variant="outline" size="sm" onClick={onPreview} className="border-emerald-300 bg-white text-emerald-900 hover:bg-emerald-50">
            <Eye className="h-3.5 w-3.5" /> {previewLabel}
          </Button>
        )}
        <Button variant="outline" size="sm" onClick={openFolder} className="border-emerald-300 bg-white text-emerald-900 hover:bg-emerald-50">
          <FolderOpen className="h-3.5 w-3.5" /> Mở thư mục chứa file
        </Button>
      </div>
    </div>
  );
}
