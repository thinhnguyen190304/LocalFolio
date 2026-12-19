"""Tạo bộ ảnh mẫu để kiểm thử thủ công: python scripts/make_fixtures_images.py"""
from __future__ import annotations

import os
import random
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "fixtures"
OUT.mkdir(exist_ok=True)
MANY = OUT / "thu-muc-anh"
MANY.mkdir(exist_ok=True)

FONT_PATH = next((p for p in [r"C:\Windows\Fonts\segoeui.ttf", r"C:\Windows\Fonts\arial.ttf"] if os.path.exists(p)), None)
random.seed(42)


def font(size: int):
    if FONT_PATH:
        return ImageFont.truetype(FONT_PATH, size)
    return ImageFont.load_default()


def make_card(path: Path, title: str, subtitle: str, color: tuple[int, int, int], size=(1000, 630)):
    img = Image.new("RGB", size, (245, 247, 250))
    d = ImageDraw.Draw(img)
    d.rounded_rectangle([12, 12, size[0] - 12, size[1] - 12], radius=28, fill=(255, 255, 255), outline=(190, 200, 215), width=4)
    d.rectangle([12, 12, 220, size[1] - 12], fill=color)
    d.ellipse([48, 120, 184, 256], fill=(255, 255, 255))
    d.text((40, 300), "ẢNH", font=font(34), fill=(255, 255, 255))
    d.text((250, 60), title, font=font(44), fill=(20, 30, 50))
    d.text((250, 140), subtitle, font=font(28), fill=(70, 80, 100))
    d.text((250, 220), "Số: 001099012345", font=font(30), fill=(20, 30, 50))
    d.text((250, 280), "Họ tên: NGUYỄN VĂN AN", font=font(30), fill=(20, 30, 50))
    d.text((250, 340), "Ngày sinh: 01/01/1990", font=font(28), fill=(70, 80, 100))
    d.text((250, 420), "Đây là ảnh mẫu để kiểm thử in A4", font=font(24), fill=(120, 130, 150))
    img.save(path, quality=92)
    print("  ✓", path.relative_to(ROOT))


make_card(OUT / "anh-cccd-mat-truoc.jpg", "CĂN CƯỚC CÔNG DÂN", "Mặt trước", (200, 60, 60))
make_card(OUT / "anh-cccd-mat-sau.jpg", "CĂN CƯỚC CÔNG DÂN", "Mặt sau", (40, 90, 180))

# Ảnh EXIF Orientation = 6: pixel lưu bị xoay 90° CCW, trình xem tự xoay 90° CW để đúng chiều.
upright = Image.new("RGB", (900, 560), (250, 245, 230))
d = ImageDraw.Draw(upright)
d.rectangle([0, 0, 900, 90], fill=(30, 60, 140))
d.text((24, 22), "MẶT TRÊN (đúng chiều)", font=font(40), fill=(255, 255, 255))
d.text((60, 160), "Ảnh này có EXIF Orientation = 6", font=font(34), fill=(30, 30, 40))
d.text((60, 230), "Nếu không xử lý EXIF, ảnh sẽ nằm ngang.", font=font(30), fill=(30, 30, 40))
d.rectangle([60, 320, 260, 500], fill=(220, 70, 70))
stored = upright.transpose(Image.Transpose.ROTATE_90)  # xoay CCW 90° để viewer xoay CW 90° thành đúng
exif = stored.getexif()
exif[274] = 6
stored.save(OUT / "anh-exif-xoay.jpg", quality=92, exif=exif)
print("  ✓ fixtures/anh-exif-xoay.jpg (EXIF orientation 6)")

# Ảnh 12MP
big = Image.new("RGB", (4000, 3000), (240, 244, 250))
db = ImageDraw.Draw(big)
for i in range(0, 4000, 250):
    db.line([(i, 0), (i, 3000)], fill=(200, 210, 230), width=3)
for j in range(0, 3000, 250):
    db.line([(0, j), (4000, j)], fill=(200, 210, 230), width=3)
db.text((200, 200), "ẢNH 12MP (4000 × 3000)", font=font(120), fill=(40, 60, 110))
big.save(OUT / "anh-12mp.jpg", quality=90)
print("  ✓ fixtures/anh-12mp.jpg", f"({(OUT / 'anh-12mp.jpg').stat().st_size / 1024:.0f} KB)")

# PNG trong suốt
png = Image.new("RGBA", (800, 800), (0, 0, 0, 0))
dp = ImageDraw.Draw(png)
dp.ellipse([80, 80, 720, 720], fill=(40, 140, 220, 255))
dp.rectangle([300, 300, 500, 500], fill=(0, 0, 0, 0))
dp.text((210, 370), "PNG trong suốt", font=font(48), fill=(255, 255, 255, 255))
png.save(OUT / "png-trong-suot.png")
print("  ✓ fixtures/png-trong-suot.png")

# GIF động 2 frame
f1 = Image.new("RGB", (320, 240), (200, 40, 40))
f2 = Image.new("RGB", (320, 240), (40, 160, 90))
ImageDraw.Draw(f1).text((40, 90), "FRAME 1", font=font(48), fill=(255, 255, 255))
ImageDraw.Draw(f2).text((40, 90), "FRAME 2", font=font(48), fill=(255, 255, 255))
f1.save(OUT / "gif-dong.gif", save_all=True, append_images=[f2], duration=400, loop=0)
print("  ✓ fixtures/gif-dong.gif")

# WebP
make_card(OUT / "anh-webp.webp", "ẢNH WEBP", "Đầu vào WebP", (30, 130, 100))
# make_card lưu .jpg theo đuôi; lưu lại đúng định dạng WebP
Image.open(OUT / "anh-webp.webp").save(OUT / "anh-webp.webp", "WEBP", quality=85)

# HEIC giả (để test thông báo lỗi rõ ràng — không phải HEIC thật)
(OUT / "anh-heic.heic").write_bytes(b"\x00\x00\x00\x18ftypheic" + b"fake-heic-data" * 200)
print("  ✓ fixtures/anh-heic.heic (giả, để test thông báo)")

# Thư mục 50 ảnh: trùng tên khác đuôi, file hỏng, nhiều kích thước
make_card(MANY / "a.jpg", "TRÙNG TÊN A", "đuôi .jpg", (90, 90, 200), size=(640, 420))
make_card(MANY / "a.png", "TRÙNG TÊN A", "đuôi .png", (200, 120, 40), size=(640, 420))
for i in range(1, 41):
    w = random.choice([640, 800, 1024, 1280, 1600, 2000])
    h = int(w * random.choice([0.66, 0.75, 1.0, 1.33]))
    img = Image.new("RGB", (w, h), (random.randint(170, 250), random.randint(170, 250), random.randint(170, 250)))
    dd = ImageDraw.Draw(img)
    dd.text((30, 30), f"Ảnh mẫu #{i} – {w}×{h}", font=font(max(24, w // 24)), fill=(30, 40, 70))
    img.save(MANY / f"anh-{i:02d}.jpg", quality=random.choice([85, 92, 96]))
for i in range(1, 6):
    img = Image.new("RGBA", (500, 400), (random.randint(0, 255), random.randint(0, 255), random.randint(0, 255), 180))
    img.save(MANY / f"trong-suot-{i:02d}.png")
for i in range(1, 3):
    make_card(MANY / f"webp-{i:02d}.webp", f"WEBP {i}", "mẫu", (60, 120, 60), size=(720, 480))
    Image.open(MANY / f"webp-{i:02d}.webp").save(MANY / f"webp-{i:02d}.webp", "WEBP", quality=82)
(MANY / "hong.jpg").write_bytes(b"day khong phai anh jpeg" * 50)
(MANY / "anh-heic.heic").write_bytes(b"\x00\x00\x00\x18ftypheic" + b"x" * 1000)
print("  ✓ fixtures/thu-muc-anh/ (~50 file: jpg, png, webp, heic giả, file hỏng, trùng tên a.jpg/a.png)")
print("Xong ảnh fixtures.")
