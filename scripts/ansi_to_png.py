#!/usr/bin/env python3
"""Render UTF-8 ANSI (incl. truecolor) captures to PNG."""
from __future__ import annotations

import os
import re
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

CSI = re.compile(r"\x1b\[([0-9;]*)m")
OSC = re.compile(r"\x1b\][^\x07]*\x07")
OTHER = re.compile(r"\x1b(?:[@-Z\\-_]|\[[0-?]*[ -/]*[@-~])")

BASIC = [
    (0, 0, 0),
    (205, 49, 49),
    (13, 188, 121),
    (229, 229, 16),
    (36, 114, 200),
    (188, 63, 188),
    (17, 168, 205),
    (229, 229, 229),
]
BRIGHT = [
    (102, 102, 102),
    (241, 76, 76),
    (35, 209, 139),
    (245, 245, 67),
    (59, 142, 234),
    (214, 112, 214),
    (41, 184, 219),
    (229, 229, 229),
]


def parse(text: str):
    text = text.replace("\r", "")
    text = OSC.sub("", text)
    y = 0
    x = 0
    fg = (220, 220, 220)
    bg = None
    bold = False
    cells = {}
    max_x = 0

    def put(ch: str):
        nonlocal x, max_x
        cells[(x, y)] = (ch, fg, bg, bold)
        x += 1
        max_x = max(max_x, x)

    for line in text.split("\n"):
        x = 0
        i = 0
        while i < len(line):
            if line[i] == "\x1b" and i + 1 < len(line) and line[i + 1] == "[":
                m = CSI.match(line, i)
                if not m:
                    i += 1
                    continue
                raw = m.group(1)
                params = [int(p) if p else 0 for p in raw.split(";")] if raw else [0]
                j = 0
                while j < len(params):
                    p = params[j]
                    if p == 0:
                        fg = (220, 220, 220)
                        bg = None
                        bold = False
                    elif p == 1:
                        bold = True
                    elif p == 2:
                        fg = (140, 140, 140)
                    elif p == 22:
                        bold = False
                    elif p == 39:
                        fg = (220, 220, 220)
                    elif p == 49:
                        bg = None
                    elif 30 <= p <= 37:
                        fg = BASIC[p - 30]
                    elif 90 <= p <= 97:
                        fg = BRIGHT[p - 90]
                    elif 40 <= p <= 47:
                        bg = BASIC[p - 40]
                    elif 100 <= p <= 107:
                        bg = BRIGHT[p - 100]
                    elif p == 38 and j + 1 < len(params):
                        if params[j + 1] == 2 and j + 4 < len(params):
                            fg = (params[j + 2], params[j + 3], params[j + 4])
                            j += 4
                        elif params[j + 1] == 5 and j + 2 < len(params):
                            j += 1
                    elif p == 48 and j + 1 < len(params):
                        if params[j + 1] == 2 and j + 4 < len(params):
                            bg = (params[j + 2], params[j + 3], params[j + 4])
                            j += 4
                        elif params[j + 1] == 5 and j + 2 < len(params):
                            j += 1
                    j += 1
                i = m.end()
                continue
            if line[i] == "\x1b":
                m = OTHER.match(line, i)
                i = m.end() if m else i + 1
                continue
            put(line[i])
            i += 1
        y += 1
    return cells, max_x, y


def render(ans_path: Path, png_path: Path, min_cols: int = 100, min_rows: int = 24):
    ans = ans_path.read_text(encoding="utf-8", errors="replace")
    lines = ans.split("\n")
    while lines and not lines[-1].strip():
        lines.pop()
    # pad to a stable frame size for slideshows
    while len(lines) < min_rows:
        lines.append("")
    ans = "\n".join(lines) + "\n"
    cells, w, h = parse(ans)
    w = max(w, min_cols)
    h = max(h, min_rows)
    cw, ch = 10, 18
    font_paths = [
        "/System/Library/Fonts/Menlo.ttc",
        "/System/Library/Fonts/Supplemental/Courier New.ttf",
    ]
    font_path = next((p for p in font_paths if os.path.exists(p)), None)
    try:
        font = ImageFont.truetype(font_path, 14) if font_path else ImageFont.load_default()
    except Exception:
        font = ImageFont.load_default()

    img = Image.new("RGB", (w * cw + 24, h * ch + 24), (12, 12, 14))
    draw = ImageDraw.Draw(img)
    for (x, y), (ch_s, fg, bg, _bold) in cells.items():
        px, py = 12 + x * cw, 12 + y * ch
        if bg:
            draw.rectangle([px, py, px + cw, py + ch], fill=bg)
        draw.text((px, py), ch_s, fill=fg, font=font)
    img.save(png_path)
    print(f"wrote {png_path} {img.size}")


def main():
    media = Path(__file__).resolve().parents[1] / "docs" / "media"
    names = sys.argv[1:] or [
        "01-pr-picker",
        "02-reviewing",
        "03-triage-highlight",
        "03b-triage-next",
        "04-published",
    ]
    for name in names:
        ans = media / f"{name}.ans"
        if not ans.exists():
            print("skip missing", ans)
            continue
        # triage frames are tall — don't force short min_rows
        min_rows = 28 if name.startswith("03") else 18
        render(ans, media / f"{name}.png", min_cols=100, min_rows=min_rows)


if __name__ == "__main__":
    main()
