# Ghi chú về thư mục `smoke/`

- `tab-1..5-*.png`, `report.json`: kết quả **smoke test 16/16** trên bản build cuối — 5 tab, tiêu đề cửa sổ `LocalFolio`, IPC raw bytes, ghi file không ghi đè, quét ảnh (kèm kích thước px), ô tự nhập cạnh dài tối đa (1600 px, preset 2560, 99999 → cảnh báo/kẹp 30000, 0 → giữ nguyên, nút Xóa), không lỗi console.
- `e2e-*.png`, `e2e-report.json`: kết quả **E2E 47/47**:
  - TN4 Nén ảnh: thả thư mục 51 ảnh → nén thật 49/51 ảnh (HEIC + file hỏng báo lỗi riêng), không ghi đè (`a` + `a (2)`).
  - TN1 Ghép A4: 2 ảnh CCCD → preview SVG, ảnh EXIF Orientation=6 xoay đúng 900×560; watermark mặc định TẮT (preview không có chữ mờ), bật lên → preview hiện chữ “Chỉ dùng để nộp hồ sơ…”.
  - TN2 Chỉnh trang PDF: 2 PDF → 5 thumbnail, xoay + xóa trang, validate khoảng trang, chặn PDF mã hóa & PDF mật khẩu; có ô bật/tắt watermark (mặc định TẮT).
  - TN3 Redaction: vẽ 2 khung che, bấm xóa còn 1 khung, lưu khung theo trang, khóa nút Xuất khi chưa có khung.
  - TN5 Sửa chữ PDF: nhận diện 11 đoạn chữ, bấm đoạn "Số CCCD" → thay số mới hiện trên overlay, chế độ "Thêm chữ" → bấm trang tạo chữ mới + cập nhật nội dung, "Xóa thay đổi này", cảnh báo trang xoay sẵn 90°, có ô bật/tắt watermark (mặc định TẮT), đã bỏ ô "Tự thu cỡ chữ".
  - TN5 Sửa chữ (tiếp): tự nhận phông gốc (Be Vietnam Pro 11pt; Times-like 12pt thường + 14pt đậm); chữ mới dài hơn vẫn giữ đúng cỡ gốc 11pt; chỉnh cỡ tay 12pt + Cập nhật giữ đúng 12pt; khung chọn bao trọn cả chữ mới tràn ra ngoài ô che cũ (fw 178 > text 173 > cover 123).
  - TN5 Sửa chữ (WYSIWYG kiểu Word): bôi đen 'chào' + B → 'chào' 700, 'bạn' 400; bôi đen 'bạn' + I → nghiêng; bôi đen 'chào' + cỡ 18pt → to 1.5×; không bôi đen + B → cả đoạn đậm/nhạt; dòng Times đậm bấm B → cả đoạn thường 400; cả đoạn đậm + chữ dài thêm → toàn bộ 700 đồng nhất.
- **Chưa tự động hoá**: các nút mở hộp thoại Save/Open gốc của Windows (Xuất PDF ở TN1/TN2/TN3/TN5, chọn file…) — kiểm tra thủ công. Watermark trong file PDF xuất ra được kiểm tra ở unit test `pdfWatermark.test.ts` (vị trí, góc xoay trang 90/180/270, font nhúng).
- **Windows Defender báo `Trojan:Win32/ClickFix.DAD!MTB` lúc 21:23** (đã xử lý): false positive trên *dòng lệnh PowerShell* test có nhúng mã JS gọi CDP (`fetch http://127.0.0.1:9222` + `WebSocket`), không phải file của app. Defender đã tự xử lý (IsActive = False); quét lại `LocalFolio.exe` và bộ cài bằng `MpCmdRun` đều “found no threats”. Đã xoá script tạm và không nhúng JS vào lệnh PowerShell nữa.
