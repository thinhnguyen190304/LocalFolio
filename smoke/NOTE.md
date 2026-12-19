# Ghi chú về thư mục `smoke/`

- `tab-1..5-*.png`, `report.json`: kết quả **smoke test 16/16** trên bản build cuối — 5 tab, IPC raw bytes, ghi file không ghi đè, quét ảnh (kèm kích thước px), ô tự nhập cạnh dài tối đa (1600 px, preset 2560, 99999 → cảnh báo/kẹp 30000, 0 → giữ nguyên, nút Xóa), không lỗi console.
- `e2e-*.png`, `e2e-report.json`: kết quả **E2E 44/44**:
  - TN4 Nén ảnh: thả thư mục 51 ảnh → nén thật 49/51 ảnh (HEIC + file hỏng báo lỗi riêng), không ghi đè (`a` + `a (2)`).
  - TN1 Ghép A4: 2 ảnh CCCD → preview SVG, ảnh EXIF Orientation=6 xoay đúng 900×560.
  - TN2 Chỉnh trang PDF: 2 PDF → 5 thumbnail, xoay + xóa trang, validate khoảng trang, chặn PDF mã hóa & PDF mật khẩu.
  - TN3 Redaction: vẽ 2 khung che, bấm xóa còn 1 khung, lưu khung theo trang, khóa nút Xuất khi chưa có khung.
  - TN5 Sửa chữ PDF: nhận diện 11 đoạn chữ, bấm đoạn "Số CCCD" → thay số mới hiện trên overlay, chế độ "Thêm chữ" → bấm trang tạo chữ mới + cập nhật nội dung, "Xóa thay đổi này", cảnh báo trang xoay sẵn 90°.
- TN5 Sửa chữ (tiếp): tự nhận phông gốc (Be Vietnam Pro 11pt; Times-like 12pt thường + 14pt đậm), tự thu cỡ chữ 11 → 7.7pt khi chữ mới dài hơn (chỉ khi tự tick ô "Tự thu cỡ chữ", sau đó tự tắt).
- TN5 Sửa chữ (tiếp): mặc định tắt tự thu (chữ dài hơn vẫn giữ 11pt gốc); chỉnh cỡ tay 12pt + Cập nhật giữ đúng 12pt; khung chọn bao trọn cả chữ mới tràn ra ngoài ô che cũ (fw 178 > text 173 > cover 123).
- TN5 Sửa chữ (WYSIWYG kiểu Word): bôi đen 'chào' + B → 'chào' 700, 'bạn' 400; bôi đen 'bạn' + I → nghiêng; bôi đen 'chào' + cỡ 18pt → to 1.5×; không bôi đen + B → cả đoạn đậm/nhạt; dòng Times đậm bấm B → cả đoạn thường 400; cả đoạn đậm + chữ dài thêm → toàn bộ 700 đồng nhất.
- **Chưa tự động hoá**: các nút mở hộp thoại Save/Open gốc của Windows (Xuất PDF ở TN1/TN2/TN3/TN5, chọn file…) — kiểm tra thủ công.
- **Windows Defender báo `Trojan:Win32/ClickFix.DAD!MTB` lúc 21:23** (đã xử lý): false positive trên *dòng lệnh PowerShell* test có nhúng mã JS gọi CDP (`fetch http://127.0.0.1:9222` + `WebSocket`), không phải file của app. Defender đã tự xử lý (IsActive = False); quét lại `giay-to-gon-nhe.exe` và bộ cài bằng `MpCmdRun` đều “found no threats”. Đã xoá script tạm và không nhúng JS vào lệnh PowerShell nữa.
