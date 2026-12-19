import type { PDFDocument } from "pdf-lib";

/** Tên app ghi vào metadata Creator/Producer của mọi PDF do app xuất ra. */
export const APP_NAME = "Giấy tờ gọn nhẹ";

/**
 * Ghi metadata sạch cho PDF xuất ra: chỉ giữ tiêu đề + tên app,
 * xóa Author/Subject/Keywords để không mang dữ liệu thừa từ file gốc.
 */
export function applyPdfMetadata(doc: PDFDocument, title: string): void {
  doc.setTitle(title);
  doc.setAuthor("");
  doc.setSubject("");
  doc.setKeywords([]);
  doc.setCreator(APP_NAME);
  doc.setProducer(APP_NAME);
}

/**
 * Metadata cho PDF "mới tinh" của tính năng Che thông tin (redaction): không mang tiêu đề, tác giả,
 * từ khóa hay tên công cụ tạo từ file gốc — chỉ đánh dấu Producer là app này.
 */
export function applyScrubbedPdfMetadata(doc: PDFDocument): void {
  doc.setTitle("");
  doc.setAuthor("");
  doc.setSubject("");
  doc.setKeywords([]);
  doc.setCreator("");
  doc.setProducer(APP_NAME);
}
