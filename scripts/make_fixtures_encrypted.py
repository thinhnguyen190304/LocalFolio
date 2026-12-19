"""Tạo PDF có mật khẩu / bị cấm copy để kiểm thử: python scripts/make_fixtures_encrypted.py"""
from pathlib import Path

from pypdf import PdfReader, PdfWriter

ROOT = Path(__file__).resolve().parent.parent
FIX = ROOT / "fixtures"
src = FIX / "01-hop-dong-3-trang.pdf"

# 1) PDF cần mật khẩu người dùng để mở
writer = PdfWriter(clone_from=PdfReader(str(src)))
writer.encrypt(user_password="1234", owner_password="owner-secret", permissions_flag=-3904)
with open(FIX / "05-co-mat-khau.pdf", "wb") as f:
    writer.write(f)
print("  ✓ fixtures/05-co-mat-khau.pdf (mật khẩu người dùng: 1234)")

# 2) PDF không cần mật khẩu mở nhưng bị mã hóa, cấm copy (owner password)
writer2 = PdfWriter(clone_from=PdfReader(str(src)))
writer2.encrypt(user_password="", owner_password="owner-secret", permissions_flag=-3904 & ~16)
with open(FIX / "06-cam-copy.pdf", "wb") as f:
    writer2.write(f)
print("  ✓ fixtures/06-cam-copy.pdf (mở được nhưng bị mã hóa, cấm copy)")
