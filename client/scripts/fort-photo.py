# Capital Fort as a dot photo for the WHERE animation: writes FORT_PHOTO in src/components/EventInfo/mapData.js.
# Source: scripts/capital-fort.jpg, a street view of the tower. It is cropped to the 4:3 frame around FOCUS_X/FOCUS_Y.
# The blue sky is flood-filled out from the top edge so the glass tower stands out cleanly against the accent colour.
# Run from anywhere: python scripts/fort-photo.py  (also saves fort-photo-preview.png next to this script)
import re
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

HERE = Path(__file__).parent
MAP_DATA = HERE.parent / 'src/components/EventInfo/mapData.js'
COLS, ROWS = 160, 120  # every other row shifted half a dot (same grid WhereMap draws)
LEVELS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz'
ZOOM = 1.12  # slight crop to drop the heavy left tree and make Capital Fort larger
FOCUS_X = 0.59  # horizontal centre of the crop (Capital Fort + Sky Fort + Vitosha)
FOCUS_Y = 0.47  # vertical centre (keeps the spikes at the top, trims extra asphalt at the bottom)
GAMMA = 1.35  # > 1 lightens mid-tones so glass and street keep texture
SHARPEN = 200  # unsharp-mask strength (%): keeps thin lines (ribs, floor bands) from averaging away

photo = Image.open(HERE / 'capital-fort.jpg').convert('RGB')

# crop to the frame's 4:3 aspect ratio
frame_w, frame_h = COLS - 0.5, ROWS - 1  # in dot cells
w, h = photo.size
base_w = min(w, round(h * frame_w / frame_h))
crop_w = round(base_w / ZOOM)
crop_h = round(crop_w * frame_h / frame_w)
x0 = int(np.clip(FOCUS_X * w - crop_w / 2, 0, w - crop_w))
y0 = int(np.clip(FOCUS_Y * h - crop_h / 2, 0, h - crop_h))
photo = photo.crop((x0, y0, x0 + crop_w, y0 + crop_h))
scale = frame_w / crop_w  # dot cells per photo pixel

# mask out the blue sky (flood-filled from the top edge so blue glass on the tower stays untouched)
rgb = np.asarray(photo, dtype=np.int16)
is_blue = (rgb[..., 2] > 160) & (rgb[..., 2] - rgb[..., 0] > 60)
sky_img = Image.fromarray((is_blue * 255).astype(np.uint8)).copy()
for x in range(0, crop_w, 4):
    if sky_img.getpixel((x, 0)) == 255:
        ImageDraw.floodfill(sky_img, (x, 0), 128)
sky = np.asarray(sky_img) == 128

# also drop thin bright cloud fringes right next to the blue sky
lum_raw = np.asarray(photo.convert('L'), dtype=np.float64) / 255
sat_raw = (rgb.max(axis=2) - rgb.min(axis=2)) / 255.0
sky_dilated = np.asarray(Image.fromarray((sky * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(5))) > 0
cloud = (lum_raw > 0.78) & (sat_raw < 0.22) & (np.arange(crop_h)[:, None] < crop_h * 0.72)
bg = sky | (sky_dilated & cloud)

sharp = photo.convert('L').filter(ImageFilter.UnsharpMask(radius=0.6 / scale, percent=SHARPEN, threshold=0))
dark = 1 - np.asarray(sharp, dtype=np.float64) / 255
dark[bg] = 0.0

lo, hi = np.percentile(dark[~bg], [5, 99.0])
sums = np.pad(dark.cumsum(0).cumsum(1), ((1, 0), (1, 0)))  # summed-area table: any box average in four lookups
half = 0.5 / scale  # half a dot cell, in photo pixels


def box(cx, cy):
    bx0, bx1 = int(np.clip(cx - half, 0, crop_w)), int(np.clip(cx + half, 0, crop_w))
    by0, by1 = int(np.clip(cy - half, 0, crop_h)), int(np.clip(cy + half, 0, crop_h))
    if bx1 <= bx0 or by1 <= by0:
        return 0.0
    return (sums[by1, bx1] - sums[by0, bx1] - sums[by1, bx0] + sums[by0, bx0]) / ((bx1 - bx0) * (by1 - by0))


vals = []
for r in range(ROWS):
    for q in range(COLS):
        darkness = box((q + (0.5 if r % 2 else 0)) / scale, r / scale)
        vals.append(np.clip((darkness - lo) / (hi - lo), 0, 1) ** GAMMA)

data = ''.join(LEVELS[round(v * 61)] for v in vals)
line = f'export const FORT_PHOTO = {{"cols": {COLS}, "rows": {ROWS}, "data": "{data}"}};'
comment = f'// Capital Fort photo as a {COLS} × {ROWS} dot grid (0–9A–Za–z = dot size), made by scripts/fort-photo.py'
source = MAP_DATA.read_text(encoding='utf-8')
source, found = re.subn(r'^//[^\n]*\nexport const FORT_PHOTO = [^\n]*$', lambda _: f'{comment}\n{line}', source, flags=re.M)
assert found == 1, 'FORT_PHOTO not found in mapData.js'
MAP_DATA.write_text(source, encoding='utf-8')

# preview: dark dots on the default yellow, as the site draws it
W, H = 960, 720
cell = max(W / frame_w, H / frame_h)
preview = Image.new('RGB', (W, H), '#F5C518')
draw = ImageDraw.Draw(preview)
for r in range(ROWS):
    for q in range(COLS):
        v = LEVELS.index(data[r * COLS + q]) / 61
        if v < 0.04:
            continue
        x, y, rad = q * cell + (cell / 2 if r % 2 else 0), r * cell, v * cell * 0.62
        draw.ellipse([x - rad, y - rad, x + rad, y + rad], fill='#0B0B0B')
preview.save(HERE / 'fort-photo-preview.png')
print(f'wrote {len(data)} dots to {MAP_DATA.name}')
