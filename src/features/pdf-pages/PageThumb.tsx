import { useEffect, useRef, useState } from "react";
import type { PDFDocumentProxy, RenderTask } from "pdfjs-dist";
import { normalizeAngle } from "../../lib/utils";

/**
 * Thumbnail 1 trang PDF render lười bằng pdf.js: chỉ vẽ khi thẻ cuộn vào tầm nhìn (IntersectionObserver)
 * và hủy RenderTask khi thẻ bị gỡ / đổi góc xoay.
 */
export function PageThumb({
  doc,
  pageIndex,
  rotation,
  targetWidth = 190,
}: {
  doc: PDFDocumentProxy;
  pageIndex: number;
  rotation: number;
  targetWidth?: number;
}) {
  const holderRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = holderRef.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisible(true);
          io.disconnect();
        }
      },
      { rootMargin: "320px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (!visible) return;
    let cancelled = false;
    let task: RenderTask | null = null;
    (async () => {
      try {
        const page = await doc.getPage(pageIndex + 1);
        if (cancelled) return;
        const canvas = canvasRef.current;
        if (!canvas) return;
        const totalRotation = normalizeAngle(page.rotate + rotation);
        const base = page.getViewport({ scale: 1, rotation: totalRotation });
        const scale = Math.min(0.55, targetWidth / base.width);
        const viewport = page.getViewport({ scale, rotation: totalRotation });
        canvas.width = Math.max(1, Math.floor(viewport.width));
        canvas.height = Math.max(1, Math.floor(viewport.height));
        task = page.render({ canvas, viewport, background: "#ffffff" });
        await task.promise;
      } catch {
        // bị hủy hoặc trang lỗi — giữ khung trống
      }
    })();
    return () => {
      cancelled = true;
      try {
        task?.cancel();
      } catch {
        // bỏ qua
      }
    };
  }, [visible, doc, pageIndex, rotation, targetWidth]);

  return (
    <div ref={holderRef} className="flex h-[150px] w-full items-center justify-center overflow-hidden rounded-lg bg-slate-100">
      <canvas ref={canvasRef} className="max-h-full max-w-full rounded-[3px] bg-white shadow-sm" />
    </div>
  );
}
