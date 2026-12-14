"""
Turn any photo into a halftone dot grid for the hero banner.

Usage:
    pip install pillow numpy
    python scripts/make-dot-grid.py photo.jpg                       # whole photo → dotGrid.js
    python scripts/make-dot-grid.py photo.jpg --crop 70 8 720 268   # left top right bottom, in photo pixels
    python scripts/make-dot-grid.py photo.jpg --out dotGrid.nevsky.js --focus 740   # another edition's picture

Pick a crop with roughly a 5:2 shape (1200 x 480). The subject should sit right of centre (the title is on the left).
--white   brightness (0-1) that counts as paper, no dot: lower it if the sky gets dots, raise it if the subject is too pale
--focus   x (0-1200) of the part to keep in view on narrow screens (phones), default 640
--out     file name inside src/components/HalftoneHero/ (default dotGrid.js); use it with <HalftoneHero grid={...} />
"""
import argparse
from pathlib import Path

import numpy as np
from PIL import Image

LEVELS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz'
WIDTH, HEIGHT, CELL = 1200, 480, 7
COLS, ROWS = WIDTH // CELL + 2, HEIGHT // CELL + 1
FOLDER = Path(__file__).resolve().parent.parent / 'src/components/HalftoneHero'


def encode(light, white):
    """light: HEIGHT x WIDTH array of 0..1 brightness → one character per dot."""
    darkness = 1 - np.clip((light - 0.06) / (white - 0.06), 0, 1) ** 1.25
    chars = []
    for r in range(ROWS):
        offset = CELL / 2 if r % 2 else 0
        for c in range(COLS):
            x = int(min(WIDTH - 1, c * CELL + offset + CELL / 2))
            y = int(min(HEIGHT - 1, r * CELL + CELL / 2))
            chars.append(LEVELS[round(darkness[y, x] * (len(LEVELS) - 1))])
    return ''.join(chars)


def write_grid(encoded, out_name='dotGrid.js', focus_x=640, source=''):
    out = FOLDER / out_name
    lines = '\n'.join(f"  '{encoded[i:i + 120]}' +" for i in range(0, len(encoded), 120))[:-2]
    credit = f'\n// Picture: {source}' if source else ''
    out.write_text(f"""// Halftone dot grid (made with scripts/make-dot-grid.py).{credit}
// Each character is one dot's darkness: '0' = no dot ... 'z' = biggest dot (62 levels).
// Rows are offset by half a cell every other row, like a real halftone screen.

const LEVELS = '{LEVELS}';

const ENCODED =
{lines};

export const DOT_GRID = {{
  cols: {COLS},
  rows: {ROWS},
  cell: {CELL}, // px between dots in the {WIDTH} x {HEIGHT} design space
  width: {WIDTH},
  height: {HEIGHT},
  focusX: {focus_x}, // design-space x kept in view on narrow screens
  values: Float32Array.from(ENCODED, (ch) => LEVELS.indexOf(ch) / (LEVELS.length - 1)),
}};
""")
    print(f'Wrote {out} ({COLS} x {ROWS} dots)')


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('photo')
    ap.add_argument('--crop', nargs=4, type=int, metavar=('LEFT', 'TOP', 'RIGHT', 'BOTTOM'))
    ap.add_argument('--white', type=float, default=0.62, help='brightness (0-1) that counts as paper, no dot')
    ap.add_argument('--focus', type=int, default=640, help='x (0-1200) kept in view on narrow screens')
    ap.add_argument('--out', default='dotGrid.js', help='file name inside src/components/HalftoneHero/')
    args = ap.parse_args()

    img = Image.open(args.photo).convert('L')
    if args.crop:
        img = img.crop(args.crop)
    img = img.resize((WIDTH, HEIGHT), Image.LANCZOS)
    light = np.asarray(img, dtype=np.float32) / 255
    write_grid(encode(light, args.white), args.out, args.focus)


if __name__ == '__main__':
    main()
