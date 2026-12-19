import * as pdfjsLib from "pdfjs-dist";
import type { PDFDocumentLoadingTask, PDFDocumentProxy } from "pdfjs-dist";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";

pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl;

function assetUrl(path: string): string {
  return new URL(`pdfjs/${path}`, document.baseURI).href;
}

function documentOptions() {
  return {
    cMapUrl: assetUrl("cmaps/"),
    cMapPacked: true,
    standardFontDataUrl: assetUrl("standard_fonts/"),
    wasmUrl: assetUrl("wasm/"),
    iccUrl: assetUrl("iccs/"),
    // Giữ tên font gốc (BaseFont) + cờ serif/mono/bold để tab Sửa chữ PDF nhận diện đúng phông chữ gốc
    fontExtraProperties: true,
  };
}

export type OpenedPdf = { doc: PDFDocumentProxy; loadingTask: PDFDocumentLoadingTask };

/**
 * Mở PDF bằng pdf.js. Hàm tự sao chép buffer (`bytes.slice()`) vì pdf.js sẽ
 * transfer (detach) ArrayBuffer sang worker — caller vẫn dùng được `bytes` của mình.
 */
export async function openPdf(bytes: Uint8Array): Promise<OpenedPdf> {
  const data = bytes.slice();
  const loadingTask = pdfjsLib.getDocument({ data, ...documentOptions() });
  const doc = await loadingTask.promise;
  return { doc, loadingTask };
}

/** Giải phóng tài liệu + worker của pdf.js (v6 bỏ `doc.destroy()`, dùng `loadingTask.destroy()`). */
export function destroyPdfDoc(doc: PDFDocumentProxy): void {
  void doc.loadingTask.destroy();
}

/** Chuyển canvas sang JPEG bytes (nền trắng đã có sẵn khi render). */
export function canvasToJpegBytes(canvas: HTMLCanvasElement, quality: number): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error("Không mã hóa được ảnh JPEG từ trang PDF"));
          return;
        }
        blob
          .arrayBuffer()
          .then((buf) => resolve(new Uint8Array(buf)))
          .catch(reject);
      },
      "image/jpeg",
      quality,
    );
  });
}
