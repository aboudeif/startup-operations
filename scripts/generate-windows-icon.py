#!/usr/bin/env python3
"""Regenerate src-tauri/icons/icon.ico from src-tauri/app-icon.png.

Why not `tauri icon`? Its ICO stores every size PNG-compressed and
omits the 128px entry. PNG-compressed entries are only understood by
Windows Vista+ shell paths; the NSIS installer and some Explorer /
taskbar contexts still expect classic BMP/DIB entries for small
sizes, which is how the app ended up with a blank/default Windows
icon. This writes the full Windows size set with DIB entries up to
128px and a PNG entry for 256px (the combination Microsoft's icon
guidance recommends).

Dev-only tool (needs Pillow: `pip install pillow`); not run in CI —
the generated icon.ico is committed. Run from the repo root:

    python3 scripts/generate-windows-icon.py
"""

import io
import struct
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / "src-tauri" / "app-icon.png"
TARGET = ROOT / "src-tauri" / "icons" / "icon.ico"

# Full Windows shell size set; 256 is stored PNG-compressed, the rest
# as 32bpp DIB (BITMAPINFOHEADER + BGRA pixels + AND mask).
ICON_SIZES = (16, 24, 32, 48, 64, 128, 256)
PNG_SIZE = 256
BITS_PER_PIXEL = 32


def dib_entry(image: Image.Image) -> bytes:
    """Encode one RGBA image as an ICO DIB entry (height doubled)."""
    width, height = image.size
    header = struct.pack(
        "<IiiHHIIiiII",
        40,  # BITMAPINFOHEADER size
        width,
        height * 2,  # XOR + AND masks stacked
        1,  # planes
        BITS_PER_PIXEL,
        0,  # BI_RGB, uncompressed
        0,  # image size (may be 0 for BI_RGB)
        0,
        0,
        0,
        0,
    )
    pixels = bytearray()
    rgba = image.tobytes()  # top-down RGBA
    for y in range(height - 1, -1, -1):  # DIB rows are bottom-up
        row = rgba[y * width * 4 : (y + 1) * width * 4]
        for x in range(width):
            r, g, b, a = row[x * 4 : x * 4 + 4]
            pixels += bytes((b, g, r, a))
    # AND mask: 1bpp, rows padded to 32 bits; alpha already carries
    # transparency, so the mask is all-zero (fully opaque shape).
    mask_row_bytes = ((width + 31) // 32) * 4
    mask = bytes(mask_row_bytes * height)
    return header + bytes(pixels) + mask


def png_entry(image: Image.Image) -> bytes:
    buffer = io.BytesIO()
    image.save(buffer, format="PNG")
    return buffer.getvalue()


def main() -> None:
    source = Image.open(SOURCE).convert("RGBA")
    entries = []
    for size in ICON_SIZES:
        resized = source.resize((size, size), Image.LANCZOS)
        data = png_entry(resized) if size == PNG_SIZE else dib_entry(resized)
        entries.append((size, data))

    header = struct.pack("<HHH", 0, 1, len(entries))  # reserved, type=icon, count
    offset = len(header) + 16 * len(entries)
    directory = bytearray()
    body = bytearray()
    for size, data in entries:
        directory += struct.pack(
            "<BBBBHHII",
            size % 256,  # 256 is encoded as 0
            size % 256,
            0,  # palette colours (none for 32bpp)
            0,  # reserved
            1,  # colour planes
            BITS_PER_PIXEL,
            len(data),
            offset,
        )
        body += data
        offset += len(data)

    TARGET.write_bytes(header + bytes(directory) + bytes(body))
    print(f"Wrote {TARGET} ({TARGET.stat().st_size} bytes, sizes {ICON_SIZES})")


if __name__ == "__main__":
    main()
