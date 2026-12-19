import type { PDFDocumentProxy } from "pdfjs-dist";
import { pdfErrorInfo } from "../errors";
import { readFile, statFile, type FileStat } from "../ipc";
import { baseName } from "../names";
import { destroyPdfDoc, openPdf } from "../pdfjs";

export type OpenedLocalPdf = { doc: PDFDocumentProxy; stat: FileStat };

/**
 * Mở một file PDF trên đĩa để xem/sửa: đọc thống kê + nội dung, mở bằng pdf.js và **chặn PDF có mã hóa / mật khẩu**
 * (pdf-lib không giải mã được nên mọi tính năng sửa đều không dùng được với loại file này).
 * Lỗi được ném ra dưới dạng `{ code, message, detail? }` tiếng Việt để UI hiển thị trực tiếp.
 */
export async function openLocalPdf(path: string): Promise<OpenedLocalPdf> {
  const stat = await statFile(path);
  const bytes = await readFile(path);
  let doc: PDFDocumentProxy;
  try {
    doc = (await openPdf(bytes)).doc;
  } catch (e) {
    throw pdfErrorInfo(e);
  }
  const perms = await doc.getPermissions();
  if (perms !== null) {
    destroyPdfDoc(doc);
    throw {
      code: "PDF_ENCRYPTED",
      message: `"${baseName(path)}" là PDF có mã hóa/bảo vệ (kể cả khi chỉ cấm sao chép). Bản này chưa hỗ trợ loại file đó — hãy lưu lại bản PDF không mã hóa rồi thử lại.`,
    };
  }
  return { doc, stat };
}

/** Thông tin tối thiểu của một file nguồn đã thêm vào danh sách (dùng để đọc lại & kiểm tra lúc xuất). */
export type SourceFileRef = { path: string; name: string; size: number; mtimeMs: number };

/**
 * Đọc lại file gốc từ đĩa ngay lúc xuất (không giữ buffer thừa trong lúc người dùng thao tác)
 * và kiểm tra file chưa bị xóa / đổi nội dung so với lúc thêm vào.
 */
export async function readVerifiedSource(src: SourceFileRef): Promise<Uint8Array> {
  let st: FileStat;
  try {
    st = await statFile(src.path);
  } catch {
    throw {
      code: "SOURCE_MISSING",
      message: `Không tìm thấy file gốc "${src.name}" (có thể đã bị xóa hoặc di chuyển). Hãy xóa file khỏi danh sách và thêm lại.`,
    };
  }
  if (st.size !== src.size || Math.abs(st.mtimeMs - src.mtimeMs) > 2000) {
    throw {
      code: "SOURCE_CHANGED",
      message: `File gốc "${src.name}" đã bị thay đổi sau khi bạn thêm vào. Hãy xóa file khỏi danh sách và thêm lại để tránh xuất sai nội dung.`,
    };
  }
  return readFile(src.path);
}
