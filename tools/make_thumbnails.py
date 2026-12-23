#!/usr/bin/env python3
"""One Bay Empty GD thumbnails from a real gameplay screenshot.
JPG quality 88; exact sizes 512x384 / 512x512 / 1280x720 /
1280x550 / 200x120; no squeezing (crops match target aspect
exactly); bold outlined ONE BAY EMPTY title ONLY on 512x384,
512x512 and 1280x720; 1280x550 carries no title; 200x120 carries
NO text/logo/buttons (clean drum-door and coin-pip crop below
the drum numbers, avoiding HUD, panel and hint bar).
Usage: python3 tools/make_thumbnails.py [source.png]
Default source: verify/11-thumb-source.png, else verify/03-play.png
(1136x640 gameplay: washer bays left, coin panel right).
"""
import os
import sys

from PIL import Image, ImageDraw, ImageFont

FONT = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
HERE = os.path.dirname(os.path.abspath(__file__))
PROJ = os.path.dirname(HERE)
OUT = os.path.join(PROJ, "dist", "gd-upload")
TITLE = "ONE BAY EMPTY"


def crop_exact(im, frac_box, tw, th):
    """Crop frac_box (fractions of source) trimmed to the exact
    target aspect around its centre, then resize. No squeeze."""
    W, H = im.size
    x0, y0, x1, y1 = (int(frac_box[0] * W), int(frac_box[1] * H),
                      int(frac_box[2] * W), int(frac_box[3] * H))
    x0, y0 = max(0, x0), max(0, y0)
    x1, y1 = min(W, x1), min(H, y1)
    w, h = x1 - x0, y1 - y0
    want = tw / th
    if w / h > want:
        nw = int(h * want)
        cx = (x0 + x1) // 2
        x0, x1 = cx - nw // 2, cx + nw // 2
    else:
        nh = int(w / want)
        cy = (y0 + y1) // 2
        y0, y1 = cy - nh // 2, cy + nh // 2
    x0, y0 = max(0, x0), max(0, y0)
    x1, y1 = min(W, x1), min(H, y1)
    return im.crop((x0, y0, x1, y1)).resize((tw, th), Image.LANCZOS)


def add_title(im, y_frac, scale=0.085):
    d = ImageDraw.Draw(im)
    W, H = im.size
    fs = int(W * scale)
    font = None
    while fs > 10:
        font = ImageFont.truetype(FONT, fs)
        width = d.textbbox((0, 0), TITLE, font=font,
                           stroke_width=max(2, fs // 9))[2]
        if width <= int(W * 0.94):
            break
        fs = int(fs * 0.92)
    band_h = int(fs * 1.5)
    cy = int(H * y_frac)
    d.rectangle([0, cy - band_h // 2, W, cy + band_h // 2],
                fill=(14, 28, 50))
    d.text((W // 2, cy), TITLE, font=font, anchor="mm",
           fill=(255, 226, 150), stroke_width=max(2, fs // 9),
           stroke_fill=(120, 84, 20))
    return im


def main():
    src = None
    if len(sys.argv) > 1:
        src = sys.argv[1]
    else:
        for cand in ("verify/11-thumb-source.png",
                     "verify/03-play.png"):
            p = os.path.join(PROJ, cand)
            if os.path.exists(p):
                src = p
                break
    if not src or not os.path.exists(src):
        print("no source screenshot found "
              "(verify/11-thumb-source.png or verify/03-play.png); "
              "run verify first")
        sys.exit(1)
    im = Image.open(src).convert("RGB")
    print("source", src, im.size)
    os.makedirs(OUT, exist_ok=True)
    jobs = [
        # name, w, h, frac crop box, title y frac or None.
        # Source layout (image coords, y down): HUD strip top,
        # two rows of bays left, coin/mission panel right.
        ("thumb-512x384.jpg", 512, 384, (0.0, 0.08, 0.68, 0.92), 0.10),
        ("thumb-512x512.jpg", 512, 512, (0.02, 0.08, 0.65, 0.95), 0.09),
        ("thumb-1280x720.jpg", 1280, 720, (0.0, 0.02, 1.0, 0.99), 0.10),
        ("thumb-1280x550.jpg", 1280, 550, (0.0, 0.08, 1.0, 0.96), None),
        # Clean gameplay region only: bottom-row drum doors and
        # gold coin pips, below the drum numbers, clear of HUD,
        # panel, hint bar and bay labels.
        ("thumb-200x120.jpg", 200, 120, (0.211, 0.66, 0.414, 0.82), None),
    ]
    for name, w, h, box, title_y in jobs:
        out = crop_exact(im, box, w, h)
        if title_y is not None:
            out = add_title(out, title_y)
        assert out.size == (w, h), (name, out.size)
        path = os.path.join(OUT, name)
        out.save(path, "JPEG", quality=88)
        print(name, out.size, os.path.getsize(path), "bytes")


if __name__ == "__main__":
    main()
