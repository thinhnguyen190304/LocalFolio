import { useState } from "react";
import { EyeOff, FilePenLine, Files, IdCard, Images, Lock, ShieldCheck } from "lucide-react";
import { ToastProvider } from "./components/ui/toast";
import { CardA4Page } from "./features/card-a4/CardA4Page";
import { PdfPagesPage } from "./features/pdf-pages/PdfPagesPage";
import { PdfEditPage } from "./features/pdf-edit/PdfEditPage";
import { RedactPage } from "./features/redact/RedactPage";
import { ImagesPage } from "./features/images/ImagesPage";
import { cn } from "./lib/utils";

type TabId = "card-a4" | "pdf-pages" | "pdf-edit" | "redact" | "images";

const TABS: { id: TabId; label: string; desc: string; icon: typeof IdCard }[] = [
  { id: "card-a4", label: "Ghép 2 mặt A4", desc: "CCCD, BHYT, bằng lái + watermark", icon: IdCard },
  { id: "pdf-pages", label: "Chỉnh trang PDF", desc: "Ghép, xếp lại, xoay, tách trang", icon: Files },
  { id: "pdf-edit", label: "Sửa chữ PDF", desc: "Thay chữ, chèn chữ, xóa chữ trên trang", icon: FilePenLine },
  { id: "redact", label: "Che thông tin", desc: "Che vĩnh viễn số tài khoản, giấy tờ", icon: EyeOff },
  { id: "images", label: "Nén & đổi ảnh", desc: "Hàng loạt JPG, PNG, WebP", icon: Images },
];

export default function App() {
  const [tab, setTab] = useState<TabId>("card-a4");

  return (
    <ToastProvider>
      <div className="flex h-full w-full overflow-hidden">
        <aside className="flex w-[268px] shrink-0 flex-col border-r border-slate-200/80 bg-white">
          <div className="flex items-center gap-3 px-5 pb-5 pt-6">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-brand-500 to-brand-700 text-white shadow-md shadow-brand-500/25">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-[15px] font-semibold tracking-tight text-slate-900">LocalFolio</p>
              <p className="truncate text-[11px] text-slate-400">Bộ công cụ giấy tờ offline</p>
            </div>
          </div>

          <nav className="flex flex-col gap-1 px-3" aria-label="Các công cụ">
            {TABS.map((t) => {
              const Icon = t.icon;
              const isActive = tab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  aria-current={isActive ? "page" : undefined}
                  className={cn(
                    "group flex w-full cursor-pointer items-start gap-3 rounded-xl px-3 py-2.5 text-left transition-colors",
                    isActive ? "bg-brand-50 ring-1 ring-brand-100" : "hover:bg-slate-50",
                  )}
                >
                  <span
                    className={cn(
                      "mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-colors",
                      isActive ? "bg-brand-600 text-white shadow-sm" : "bg-slate-100 text-slate-500 group-hover:bg-slate-200 group-hover:text-slate-700",
                    )}
                  >
                    <Icon className="h-4 w-4" />
                  </span>
                  <span className="min-w-0">
                    <span className={cn("block text-sm font-medium", isActive ? "text-brand-900" : "text-slate-700")}>{t.label}</span>
                    <span className={cn("mt-0.5 block text-[11px] leading-snug", isActive ? "text-brand-700/70" : "text-slate-400")}>{t.desc}</span>
                  </span>
                </button>
              );
            })}
          </nav>

          <div className="mt-auto p-4">
            <div className="rounded-2xl border border-emerald-100 bg-emerald-50/70 p-3.5">
              <div className="flex items-center gap-2 text-emerald-800">
                <Lock className="h-4 w-4" />
                <p className="text-xs font-semibold">100% xử lý trên máy</p>
              </div>
              <p className="mt-1.5 text-[11px] leading-relaxed text-emerald-800/70">
                File không rời khỏi máy bạn. Không tài khoản, không tải lên, không cần internet.
              </p>
            </div>
            <p className="mt-3 text-center text-[10px] text-slate-400">Phiên bản 0.1.0 · MIT · Windows</p>
          </div>
        </aside>

        <main className="thin-scroll min-w-0 flex-1 overflow-y-auto bg-[#f4f6fb]">
          <div className={cn("min-h-full", tab !== "card-a4" && "hidden")}>
            <CardA4Page active={tab === "card-a4"} />
          </div>
          <div className={cn("min-h-full", tab !== "pdf-pages" && "hidden")}>
            <PdfPagesPage active={tab === "pdf-pages"} />
          </div>
          <div className={cn("min-h-full", tab !== "pdf-edit" && "hidden")}>
            <PdfEditPage active={tab === "pdf-edit"} />
          </div>
          <div className={cn("min-h-full", tab !== "redact" && "hidden")}>
            <RedactPage active={tab === "redact"} />
          </div>
          <div className={cn("min-h-full", tab !== "images" && "hidden")}>
            <ImagesPage active={tab === "images"} />
          </div>
        </main>
      </div>
    </ToastProvider>
  );
}
