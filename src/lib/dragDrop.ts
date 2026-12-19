import { useEffect, useState } from "react";
import { getCurrentWebview } from "@tauri-apps/api/webview";

/**
 * Lắng nghe sự kiện kéo-thả file/thư mục từ Windows Explorer (native drag-drop của Tauri).
 * Chỉ hoạt động khi `enabled = true` (tab đang mở) để tránh 4 tab cùng nhận một lần thả.
 */
export function useTauriDragDrop(enabled: boolean, onDropPaths: (paths: string[]) => void) {
  const [isDragging, setIsDragging] = useState(false);

  useEffect(() => {
    if (!enabled) {
      setIsDragging(false);
      return;
    }
    let disposed = false;
    let unlisten: (() => void) | undefined;

    getCurrentWebview()
      .onDragDropEvent((event) => {
        const payload = event.payload;
        if (payload.type === "enter" || payload.type === "over") {
          setIsDragging(true);
        } else if (payload.type === "leave") {
          setIsDragging(false);
        } else if (payload.type === "drop") {
          setIsDragging(false);
          if (payload.paths.length > 0) onDropPaths(payload.paths);
        }
      })
      .then((fn) => {
        if (disposed) fn();
        else unlisten = fn;
      })
      .catch(() => {
        // Không chạy trong Tauri (vd: mở bằng trình duyệt) — bỏ qua
      });

    return () => {
      disposed = true;
      unlisten?.();
    };
  }, [enabled, onDropPaths]);

  return isDragging;
}
