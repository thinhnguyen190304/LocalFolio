import { pickSavePath, writeFile } from "../ipc";
import { suggestOutputPath } from "../names";

/** Kết quả một lần xuất PDF: đường dẫn thực tế đã ghi (có thể thêm " (2)" nếu trùng), bytes và mô tả ngắn. */
export type ExportResult = { path: string; bytes: Uint8Array; meta: string };

/** Kết quả hàm dựng PDF: `null` nghĩa là người dùng hủy giữa chừng → không ghi file nào. */
export type BuildPdfResult = { bytes: Uint8Array; meta: string } | null;

export type ProgressReporter = (done: number, total: number) => void;

/**
 * Hỏi người dùng nơi lưu PDF mới (hộp thoại Save của Windows), gợi ý sẵn tên
 * `<tên file gốc><hậu tố>.pdf` cạnh file gốc. Trả về `null` nếu người dùng hủy.
 */
export async function pickPdfSaveTarget(opts: {
  dialogTitle: string;
  sourcePath: string;
  suffix: string;
}): Promise<string | null> {
  return pickSavePath({
    title: opts.dialogTitle,
    defaultPath: suggestOutputPath(opts.sourcePath, opts.suffix, "pdf"),
    filters: [{ name: "PDF", extensions: ["pdf"] }],
  });
}

export type PdfExportJob = {
  /** Tiêu đề hộp thoại Save. */
  dialogTitle: string;
  /** File gốc — dùng để gợi ý tên + thư mục lưu cạnh đó. */
  sourcePath: string;
  /** Hậu tố tên file gợi ý, vd "_chinh-sua". */
  suffix: string;
  /** Gọi ngay sau khi người dùng chọn xong nơi lưu (bật trạng thái bận). */
  onStart?: () => void;
  onProgress?: ProgressReporter;
  /**
   * Chiến lược dựng PDF riêng của từng tính năng (Strategy): nhận hàm báo tiến độ,
   * trả về bytes + mô tả ngắn; trả về `null` nếu hủy giữa chừng (không ghi file).
   */
  build: (report: ProgressReporter) => Promise<BuildPdfResult>;
};

/**
 * Khung xuất PDF dùng chung cho mọi tính năng (Template Method + Strategy):
 * hỏi nơi lưu → dựng nội dung bằng hàm `build` → ghi ra file mới qua Rust (không bao giờ ghi đè).
 * Trả về `null` nếu người dùng hủy hộp thoại Save hoặc hủy giữa chừng.
 */
export async function exportPdf(job: PdfExportJob): Promise<ExportResult | null> {
  const target = await pickPdfSaveTarget({
    dialogTitle: job.dialogTitle,
    sourcePath: job.sourcePath,
    suffix: job.suffix,
  });
  if (!target) return null;

  job.onStart?.();
  const built = await job.build((done, total) => job.onProgress?.(done, total));
  if (!built) return null;

  const written = await writeFile(target, built.bytes);
  return { path: written.path, bytes: built.bytes, meta: built.meta };
}
