import { useEffect, useState, type RefObject } from "react";

/**
 * Theo dõi bề rộng (px) của một phần tử DOM bằng ResizeObserver.
 * `activeKey` đổi (vd khi mở file mới) thì đo lại; trả về 0 khi phần tử chưa gắn.
 */
export function useElementWidth(ref: RefObject<HTMLElement | null>, activeKey: unknown = true): number {
  const [width, setWidth] = useState(0);

  useEffect(() => {
    if (!activeKey) return;
    const el = ref.current;
    if (!el) return;
    const update = () => setWidth(Math.floor(el.clientWidth));
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref, activeKey]);

  return width;
}
