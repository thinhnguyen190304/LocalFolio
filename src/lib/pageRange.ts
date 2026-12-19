export type PageRange = { from: number; to: number };

export type ParseRangesResult = { ranges: PageRange[]; error?: string };

/**
 * Phân tích chuỗi khoảng trang kiểu "1-3, 5" (1-based, tính cả hai đầu).
 * Chấp nhận dấu phẩy, khoảng trắng, chấm phẩy, gạch ngang thường/en-dash/em-dash.
 */
export function parsePageRanges(input: string, totalPages: number): ParseRangesResult {
  const raw = input.trim();
  if (!raw) {
    return { ranges: [], error: "Nhập khoảng trang, ví dụ: 1-3, 5" };
  }
  if (!Number.isFinite(totalPages) || totalPages < 1) {
    return { ranges: [], error: "Chưa có trang nào để tách" };
  }

  const tokens = raw
    .replace(/[–—−]/g, "-")
    .replace(/\s*-\s*/g, "-")
    .split(/[,;\s]+/)
    .map((t) => t.trim())
    .filter(Boolean);

  if (tokens.length === 0) {
    return { ranges: [], error: "Nhập khoảng trang, ví dụ: 1-3, 5" };
  }

  const ranges: PageRange[] = [];
  for (const token of tokens) {
    const m = /^(\d+)(?:\s*-\s*(\d+))?$/.exec(token);
    if (!m) {
      return { ranges: [], error: `Không hiểu "${token}". Hãy nhập dạng 1-3 hoặc 5.` };
    }
    const from = Number(m[1]);
    const to = m[2] ? Number(m[2]) : from;
    if (from < 1 || to < 1) {
      return { ranges: [], error: `Trang phải bắt đầu từ 1 (bạn nhập "${token}").` };
    }
    if (from > to) {
      return { ranges: [], error: `Khoảng "${token}" ngược thứ tự (trang đầu phải nhỏ hơn hoặc bằng trang cuối).` };
    }
    if (to > totalPages) {
      return { ranges: [], error: `Tài liệu chỉ có ${totalPages} trang, không có trang ${to}.` };
    }
    ranges.push({ from, to });
  }

  return { ranges };
}

export function rangeLabel(r: PageRange): string {
  return r.from === r.to ? `${r.from}` : `${r.from}-${r.to}`;
}
