// Tạo bộ file PDF mẫu để kiểm thử thủ công: node scripts/make-fixtures-pdf.mjs
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { PDFDocument, StandardFonts, degrees, rgb } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const outDir = join(root, "fixtures");
mkdirSync(outDir, { recursive: true });

const fontBytes = readFileSync(join(root, "src/assets/fonts/BeVietnamPro-Regular.ttf"));

async function newDoc() {
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const font = await doc.embedFont(fontBytes, { subset: true });
  return { doc, font };
}

function writePdf(doc, name) {
  const bytes = doc.save({ useObjectStreams: true });
  return bytes.then((b) => {
    writeFileSync(join(outDir, name), b);
    console.log("  ✓", name, `(${(b.length / 1024).toFixed(1)} KB)`);
  });
}

// 1) Hợp đồng 3 trang có chữ tiếng Việt + thông tin nhạy cảm để thử che
{
  const { doc, font } = await newDoc();
  const lines = [
    "CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM",
    "Độc lập – Tự do – Hạnh phúc",
    "",
    "HỢP ĐỒNG MẪU (bản kiểm thử)",
    "Bên A: NGUYỄN VĂN AN",
    "Số CCCD: 001099012345",
    "Số tài khoản: 0123456789 – Ngân hàng ABC",
    "Địa chỉ: 123 Đường Nguyễn Trãi, Thanh Xuân, Hà Nội",
    "Điện thoại: 0912 345 678",
    "",
    "Điều 1. Nội dung hợp đồng mẫu dùng để thử nghiệm chức năng che thông tin.",
    "Điều 2. Mọi thông tin trên là giả định, không liên quan đến người thật.",
  ];
  for (let p = 1; p <= 3; p += 1) {
    const page = doc.addPage([595.28, 841.89]);
    lines.forEach((line, i) => {
      page.drawText(line, { x: 56, y: 780 - i * 24, size: i === 0 ? 13 : 11, font, color: rgb(0.1, 0.1, 0.15) });
    });
    page.drawText(`Trang ${p} / 3`, { x: 56, y: 40, size: 9, font, color: rgb(0.4, 0.4, 0.45) });
  }
  doc.setTitle("Hợp đồng mẫu"); doc.setAuthor("Nguyễn Văn An"); doc.setSubject("Tài liệu kiểm thử");
  doc.setKeywords(["hop-dong", "kiem-thu"]); doc.setCreator("fixtures"); doc.setProducer("fixtures");
  await writePdf(doc, "01-hop-dong-3-trang.pdf");
}

// 2) PDF có trang xoay sẵn 90°
{
  const { doc, font } = await newDoc();
  const p1 = doc.addPage([595.28, 841.89]);
  p1.drawText("Trang 1 – chiều dọc bình thường", { x: 56, y: 760, size: 14, font });
  const p2 = doc.addPage([595.28, 841.89]);
  p2.drawText("Trang 2 – đã xoay sẵn 90° trong file gốc", { x: 56, y: 760, size: 14, font });
  p2.setRotation(degrees(90));
  await writePdf(doc, "02-xoay-90.pdf");
}

// 3) Tài liệu 30 trang (vượt ngưỡng cảnh báo 25 trang của Redaction)
{
  const { doc, font } = await newDoc();
  for (let p = 1; p <= 30; p += 1) {
    const page = doc.addPage([595.28, 841.89]);
    page.drawText(`TÀI LIỆU DÀI 30 TRANG – TRANG ${p}`, { x: 56, y: 780, size: 14, font });
    page.drawText("Số tài khoản cần che: 9876543210", { x: 56, y: 740, size: 12, font });
    for (let l = 0; l < 12; l += 1) {
      page.drawText(`Dòng nội dung mẫu số ${l + 1} trên trang ${p}.`, { x: 56, y: 700 - l * 22, size: 11, font, color: rgb(0.2, 0.2, 0.25) });
    }
  }
  await writePdf(doc, "03-tai-lieu-30-trang.pdf");
}

// 4) PDF dùng font chuẩn (không nhúng) để thử PDF có form/annotation đơn giản
{
  const doc = await PDFDocument.create();
  const helv = await doc.embedFont(StandardFonts.Helvetica);
  const page = doc.addPage([595.28, 841.89]);
  page.drawText("Form mau - thong tin dien san", { x: 56, y: 780, size: 14, font: helv });
  const form = doc.getForm();
  const field = form.createTextField("so_dien_thoai");
  field.setText("0912345678");
  field.addToPage(page, { x: 56, y: 700, width: 200, height: 24 });
  await writePdf(doc, "04-form-dien-san.pdf");
}

// 5) PDF có dòng bị tách mảnh (mô phỏng pdf.js tách "Kính g" + "ửi:" do đổi font, và "n ă m" do giãn chữ)
{
  const { doc, font } = await newDoc();
  const boldBytes = readFileSync(join(root, "src/assets/fonts/BeVietnamPro-SemiBold.ttf"));
  const bold = await doc.embedFont(boldBytes, { subset: true });
  const page = doc.addPage([595.28, 841.89]);
  const size = 14;
  // Dòng 1: "Kính g" (font thường) + "ửi: ông Nguyễn Văn An" (font đậm) vẽ liền nhau -> pdf.js tách 2 mảnh
  const part1 = "Kính g";
  const w1 = font.widthOfTextAtSize(part1, size);
  page.drawText(part1, { x: 56, y: 760, size, font });
  page.drawText("ửi: ông Nguyễn Văn An", { x: 56 + w1, y: 760, size, font: bold });
  // Dòng 2: chữ "năm" vẽ từng ký tự có giãn nhẹ 2pt, phần còn lại vẽ liền
  let x = 56;
  const y2 = 720;
  for (const ch of "năm") {
    page.drawText(ch, { x, y: y2, size, font });
    x += font.widthOfTextAtSize(ch, size) + 2;
  }
  page.drawText(" 2026 là năm kiểm thử", { x, y: y2, size, font });
  await writePdf(doc, "07-dong-bi-cat.pdf");
}

// 6) PDF dùng font có chân (Times-like: Tinos) thường + đậm để thử nhận diện phông gốc
{
  const { doc } = await newDoc();
  const reg = await doc.embedFont(readFileSync(join(root, "src/assets/fonts/Tinos-Regular.ttf")), { subset: true });
  const boldTinos = await doc.embedFont(readFileSync(join(root, "src/assets/fonts/Tinos-Bold.ttf")), { subset: true });
  const page = doc.addPage([595.28, 841.89]);
  page.drawText("Điều khoản thanh toán: trong vòng 30 ngày", { x: 56, y: 760, size: 12, font: reg });
  page.drawText("TỔNG CỘNG: 1.000.000 VNĐ", { x: 56, y: 730, size: 14, font: boldTinos });
  page.drawText("Ghi chú: xuất hóa đơn điện tử", { x: 56, y: 700, size: 12, font: reg });
  await writePdf(doc, "08-font-co-chan.pdf");
}

console.log("Xong PDF fixtures.");
