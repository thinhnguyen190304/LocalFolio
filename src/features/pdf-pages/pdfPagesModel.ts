import { normalizeAngle } from "../../lib/utils";

/** Một file PDF nguồn đã thêm vào danh sách. */
export type SourceDoc = {
  id: string;
  path: string;
  name: string;
  size: number;
  mtimeMs: number;
  pageCount: number;
};

/** Một trang trong danh sách xuất (tham chiếu tới file nguồn + góc xoay). */
export type PageItem = {
  key: string;
  sourceId: string;
  sourceName: string;
  pageIndex: number; // 0-based
  baseRotation: number; // góc gốc của trang trong PDF (0/90/180/270)
  userRotation: number; // góc người dùng xoay thêm (0/90/180/270)
};

/** Tạo danh sách trang ban đầu cho 1 file nguồn từ góc xoay gốc của từng trang. */
export function createPageItems(sourceId: string, sourceName: string, baseRotations: number[]): PageItem[] {
  return baseRotations.map((rot, i) => ({
    key: `${sourceId}-p${i}`,
    sourceId,
    sourceName,
    pageIndex: i,
    baseRotation: normalizeAngle(rot),
    userRotation: 0,
  }));
}

/** Góc xoay thực của trang khi xuất = góc gốc + góc người dùng xoay thêm. */
export function pageDisplayRotation(item: PageItem): number {
  return normalizeAngle(item.baseRotation + item.userRotation);
}

/** Xoay thêm `delta` độ cho đúng 1 trang (giữ nguyên thứ tự). */
export function rotatePageItem(items: PageItem[], key: string, delta: number): PageItem[] {
  return items.map((p) => (p.key === key ? { ...p, userRotation: normalizeAngle(p.userRotation + delta) } : p));
}

/** Bỏ 1 trang khỏi danh sách. */
export function removePageItem(items: PageItem[], key: string): PageItem[] {
  return items.filter((p) => p.key !== key);
}

/** Kéo-thả đổi chỗ 2 trang (kể cả xuyên file nguồn); khoá không hợp lệ → giữ nguyên. */
export function movePageItem(items: PageItem[], activeKey: string, overKey: string): PageItem[] {
  if (activeKey === overKey) return items;
  const oldIndex = items.findIndex((p) => p.key === activeKey);
  const newIndex = items.findIndex((p) => p.key === overKey);
  if (oldIndex < 0 || newIndex < 0) return items;
  const next = [...items];
  const [moved] = next.splice(oldIndex, 1);
  next.splice(newIndex, 0, moved);
  return next;
}

/** Các file nguồn thực sự còn được dùng bởi danh sách trang (để chỉ đọc lại những file cần thiết lúc xuất). */
export function usedSourceDocs(sources: SourceDoc[], pages: PageItem[]): SourceDoc[] {
  const ids = new Set(pages.map((p) => p.sourceId));
  return sources.filter((s) => ids.has(s.id));
}
