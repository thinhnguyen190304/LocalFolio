export type ErrorInfo = { code: string; message: string; detail?: string };

/** Chuẩn hóa mọi loại lỗi (lỗi từ Rust, Error của JS, chuỗi...) thành thông tin hiển thị tiếng Việt. */
export function toErrorInfo(err: unknown): ErrorInfo {
  if (err && typeof err === "object") {
    const anyErr = err as Record<string, unknown>;
    if (typeof anyErr.message === "string") {
      const code = typeof anyErr.code === "string" ? anyErr.code : "ERROR";
      const detail =
        typeof anyErr.detail === "string" && anyErr.detail
          ? anyErr.detail
          : err instanceof Error
            ? err.stack
            : undefined;
      return { code, message: anyErr.message, detail };
    }
  }
  if (typeof err === "string") {
    try {
      const parsed = JSON.parse(err) as Record<string, unknown>;
      if (parsed && typeof parsed.message === "string") {
        return {
          code: typeof parsed.code === "string" ? parsed.code : "ERROR",
          message: parsed.message,
          detail: typeof parsed.detail === "string" ? parsed.detail : undefined,
        };
      }
    } catch {
      // không phải JSON — dùng nguyên chuỗi
    }
    return { code: "ERROR", message: err };
  }
  return { code: "UNKNOWN", message: "Đã có lỗi không mong muốn xảy ra", detail: String(err) };
}

export function errorDetailText(info: ErrorInfo): string {
  return `[${info.code}] ${info.message}${info.detail ? `\n${info.detail}` : ""}`;
}

/** Map lỗi từ pdf.js sang thông báo tiếng Việt thân thiện. */
export function pdfErrorInfo(err: unknown): ErrorInfo {
  const e = (err ?? {}) as { name?: string; message?: string; code?: number };
  if (e.name === "PasswordException" || e.code === 1 || e.code === 2) {
    return {
      code: "PDF_PASSWORD",
      message:
        "PDF này được bảo vệ bằng mật khẩu. Bản v1 chưa hỗ trợ mở PDF có mật khẩu — hãy mở khóa bằng trình đọc PDF rồi thử lại.",
      detail: e.message,
    };
  }
  if (e.name === "InvalidPDFException" || e.name === "FormatError") {
    return {
      code: "PDF_INVALID",
      message: "File không phải PDF hợp lệ hoặc đã bị hỏng.",
      detail: e.message,
    };
  }
  if (e.name === "RenderingCancelledException") {
    return { code: "CANCELLED", message: "Đã hủy hiển thị.", detail: e.message };
  }
  return toErrorInfo(err);
}
