#!/usr/bin/env python3
"""One Bay Empty art: original PIL-drawn sprites only.

Snowy Hokkaido coin laundromat at night: deep blue wall, frosty
window with falling snow, warm hanging lamps, tiled floor.
Drums are washer fronts in seven colours with gold coin pips
showing their slide weight (1-3 coins).
"""
import math
import os
import random

from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ART = os.path.join(ROOT, "art")
os.makedirs(ART, exist_ok=True)
BOLD = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
SERIF = "/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf"

# drum colours 1..7, weights 2,1,3,1,2,3,1 (model.lua WEIGHT)
DRUM_COLORS = [(232, 102, 76), (32, 160, 158), (238, 178, 44),
               (146, 92, 168), (84, 150, 220), (196, 70, 84),
               (96, 190, 130)]
DRUM_WEIGHT = [2, 1, 3, 1, 2, 3, 1]


def save(img, name):
    img.save(os.path.join(ART, name))
    print(name, img.size)


def background():
    W, H = 1136, 640
    img = Image.new("RGB", (W, H), (22, 38, 64))
    d = ImageDraw.Draw(img, "RGBA")
    for y in range(H):
        t = y / H
        d.line([(0, y), (W, y)],
               fill=(int(18 + 22 * t), int(34 + 30 * t),
                     int(58 + 34 * t)))
    rng = random.Random(37)
    # frosty window, top right, snow outside
    d.rounded_rectangle([812, 56, 1088, 252], 14,
                        fill=(168, 200, 228), outline=(240, 244, 248),
                        width=8)
    d.line([(950, 56), (950, 252)], fill=(240, 244, 248), width=6)
    d.line([(812, 154), (1088, 154)], fill=(240, 244, 248), width=6)
    for _ in range(90):
        x, y = rng.uniform(822, 1078), rng.uniform(64, 244)
        r = rng.uniform(1.5, 4.5)
        d.ellipse([x - r, y - r, x + r, y + r],
                  fill=(255, 255, 255, 210))
    d.polygon([(812, 252), (900, 196), (990, 252)],
              fill=(226, 238, 250))
    d.polygon([(950, 252), (1020, 210), (1088, 252)],
              fill=(210, 228, 246))
    # wall tiles hint
    for row in range(7):
        y = 40 + row * 64
        for x in range(-1, 9):
            d.rectangle([x * 150 + (70 if row % 2 else 0), y,
                         x * 150 + (70 if row % 2 else 0) + 142,
                         y + 56], outline=(255, 255, 255, 13),
                        width=2)
    # shelf with soap boxes, top left
    d.rectangle([36, 150, 300, 162], fill=(110, 84, 56))
    d.rectangle([36, 150, 300, 155], fill=(148, 114, 78))
    x = 48
    for col in [(232, 150, 90), (120, 190, 200), (240, 220, 150),
                (170, 140, 210), (140, 210, 160)]:
        d.rectangle([x, 104, x + 42, 150], fill=col,
                    outline=(50, 44, 40), width=2)
        d.ellipse([x + 11, 116, x + 31, 136],
                  outline=(255, 255, 255), width=3)
        x += 50
    # hanging lamps
    for bx in (240, 568, 896):
        d.line([(bx, 0), (bx, 52)], fill=(24, 24, 28), width=4)
        d.ellipse([bx - 52, 44, bx + 52, 120],
                  fill=(255, 214, 130, 52))
        d.polygon([(bx - 34, 78), (bx + 34, 78), (bx + 16, 50),
                   (bx - 16, 50)], fill=(52, 58, 66))
        d.ellipse([bx - 13, 72, bx + 13, 94],
                  fill=(255, 226, 160))
    # floor tiles + drain
    d.rectangle([0, 548, W, H], fill=(44, 56, 72))
    for x in range(0, W + 90, 90):
        d.line([(x, 548), (x - 34, H)], fill=(30, 40, 54), width=3)
    d.line([(0, 548), (W, 548)], fill=(120, 150, 180), width=4)
    d.ellipse([520, 584, 616, 622], outline=(150, 175, 200),
              width=4)
    for i in range(5):
        d.line([(536 + i * 16, 592), (536 + i * 16, 614)],
               fill=(150, 175, 200), width=3)
    save(img, "background.png")


def drum(idx):
    """Washer front: coloured body, round glass door, coin pips."""
    W, H = 200, 220
    col = DRUM_COLORS[idx]
    dark = tuple(int(c * 0.62) for c in col)
    light = tuple(min(255, int(c * 1.25) + 18) for c in col)
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(img, "RGBA")
    d.rounded_rectangle([6, 6, W - 6, H - 6], 20, fill=col,
                        outline=dark, width=5)
    d.rounded_rectangle([6, 6, W - 6, 52], 20, fill=light)
    d.rectangle([6, 34, W - 6, 52], fill=light)
    # control knobs + coin slot on the top strip
    d.ellipse([22, 16, 48, 42], fill=(245, 245, 240),
              outline=dark, width=3)
    d.line([(35, 29), (43, 20)], fill=dark, width=4)
    d.rounded_rectangle([W - 52, 14, W - 24, 44], 6,
                        fill=(245, 245, 240), outline=dark, width=3)
    d.rectangle([W - 40, 20, W - 36, 38], fill=(70, 70, 76))
    # round door with laundry swirl inside
    cx, cy, r = W // 2, 128, 62
    d.ellipse([cx - r, cy - r, cx + r, cy + r],
              fill=(232, 238, 242), outline=dark, width=7)
    d.ellipse([cx - r + 13, cy - r + 13, cx + r - 13, cy + r - 13],
              fill=(58, 84, 110))
    for k in range(3):
        a0 = k * 2.1 + idx
        pts = []
        for t in range(21):
            a = a0 + t / 20 * 2.4
            rr = 8 + t / 20 * 36
            pts.append((cx + rr * math.cos(a),
                        cy + rr * math.sin(a)))
        d.line(pts, fill=(190, 220, 240, 200), width=9)
    d.ellipse([cx - 30, cy - 44, cx + 6, cy - 16],
              fill=(255, 255, 255, 70))
    # gold coin pips = slide weight
    w = DRUM_WEIGHT[idx]
    for i in range(w):
        x = cx + (i - (w - 1) / 2) * 34
        d.ellipse([x - 13, H - 34, x + 13, H - 8],
                  fill=(244, 196, 64), outline=(160, 116, 20),
                  width=3)
        d.ellipse([x - 7, H - 28, x + 7, H - 14],
                  outline=(160, 116, 20), width=2)
    save(img, "drum%d.png" % (idx + 1))


def bay_empty():
    W, H = 200, 220
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(img, "RGBA")
    d.rounded_rectangle([6, 6, W - 6, H - 6], 20,
                        fill=(16, 26, 42, 190),
                        outline=(150, 180, 210), width=4)
    # dashed inner outline: the one workspace
    for x in range(24, W - 24, 26):
        d.line([(x, 26), (x + 14, 26)], fill=(244, 196, 64), width=5)
        d.line([(x, H - 26), (x + 14, H - 26)],
               fill=(244, 196, 64), width=5)
    for y in range(24, H - 24, 26):
        d.line([(26, y), (26, y + 14)], fill=(244, 196, 64), width=5)
        d.line([(W - 26, y), (W - 26, y + 14)],
               fill=(244, 196, 64), width=5)
    # floor drain + hose stub in the empty bay
    d.ellipse([70, 150, 130, 182], outline=(120, 150, 180), width=4)
    d.arc([58, 52, 142, 136], 200, 520, fill=(120, 150, 180),
          width=9)
    save(img, "bay_empty.png")


def coin():
    S = 96
    img = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(img, "RGBA")
    d.ellipse([6, 6, S - 6, S - 6], fill=(244, 196, 64),
              outline=(160, 116, 20), width=5)
    d.ellipse([20, 20, S - 20, S - 20],
              outline=(160, 116, 20), width=4)
    save(img, "coin.png")


def title():
    W, H = 900, 240
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(img, "RGBA")
    text = "ONE BAY EMPTY"
    size = 118
    font = ImageFont.truetype(SERIF, size)
    while d.textlength(text, font=font) > W - 60 and size > 30:
        size -= 4
        font = ImageFont.truetype(SERIF, size)
    tw = d.textlength(text, font=font)
    x = (W - tw) / 2
    for dx, dy in [(4, 4), (-3, 3), (3, -3), (-3, -3), (0, 5)]:
        d.text((x + dx, 40 + dy), text, font=font,
               fill=(14, 26, 44, 255))
    d.text((x, 40), text, font=font, fill=(255, 226, 150, 255))
    # snow dots over the letters
    rng = random.Random(5)
    for _ in range(46):
        sx, sy = rng.uniform(30, W - 30), rng.uniform(16, 170)
        r = rng.uniform(2, 5)
        d.ellipse([sx - r, sy - r, sx + r, sy + r],
                  fill=(255, 255, 255, 220))
    save(img, "title.png")


def panel():
    W, H = 700, 520
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(img, "RGBA")
    d.rounded_rectangle([4, 4, W - 4, H - 4], 26,
                        fill=(20, 36, 58, 242),
                        outline=(244, 196, 64), width=5)
    d.rounded_rectangle([18, 18, W - 18, H - 18], 20,
                        outline=(120, 170, 210, 160), width=3)
    save(img, "panel.png")


def star():
    S = 96
    img = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(img, "RGBA")
    pts = []
    for i in range(10):
        a = -math.pi / 2 + i * math.pi / 5
        r = 42 if i % 2 == 0 else 18
        pts.append((S / 2 + r * math.cos(a), S / 2 + r * math.sin(a)))
    d.polygon(pts, fill=(255, 255, 255))
    save(img, "star.png")


def lock():
    S = 72
    img = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(img, "RGBA")
    d.arc([18, 6, 54, 48], 180, 360, fill=(230, 230, 230), width=8)
    d.rounded_rectangle([12, 30, 60, 66], 8, fill=(230, 230, 230))
    d.ellipse([31, 42, 41, 52], fill=(60, 60, 66))
    save(img, "lock.png")


def check():
    S = 72
    img = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(img, "RGBA")
    d.line([(14, 38), (30, 54), (58, 18)], fill=(255, 255, 255),
           width=11)
    save(img, "check.png")


def particle():
    S = 48
    img = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(img, "RGBA")
    d.ellipse([8, 8, S - 8, S - 8], fill=(255, 255, 255))
    save(img, "particle.png")


def snowflake():
    S = 96
    img = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(img, "RGBA")
    for k in range(6):
        a = k * math.pi / 3
        x2, y2 = 48 + 40 * math.cos(a), 48 + 40 * math.sin(a)
        d.line([(48, 48), (x2, y2)], fill=(240, 248, 255), width=7)
        for t in (0.55, 0.8):
            bx, by = 48 + 40 * t * math.cos(a), 48 + 40 * t * math.sin(a)
            for s in (-0.7, 0.7):
                d.line([(bx, by),
                        (bx + 15 * math.cos(a + s),
                         by + 15 * math.sin(a + s))],
                       fill=(240, 248, 255), width=5)
    save(img, "snowflake.png")


def atlas():
    names = (["background", "title"]
             + ["drum%d" % i for i in range(1, 8)]
             + ["bay_empty", "coin", "panel", "star", "lock",
                "check", "particle", "snowflake"])
    lines = []
    for n in names:
        lines.append("images {\n  image: \"/art/%s.png\"\n}" % n)
    lines.append("margin: 2\nextrude_borders: 2")
    with open(os.path.join(ART, "atlas.atlas"), "w") as f:
        f.write("\n".join(lines) + "\n")
    print("atlas.atlas", len(names), "images")


if __name__ == "__main__":
    background()
    for i in range(7):
        drum(i)
    bay_empty()
    coin()
    title()
    panel()
    star()
    lock()
    check()
    particle()
    snowflake()
    atlas()
