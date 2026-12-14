// The avatar doodle format (server/API.md, "Avatar doodle"): a 40 × 64 grid of cells, row by row from the top left,
// each 0 (no dot), 1 (small), 2 (medium) or 3 (large). Four cells per byte, most significant bits first:
// 640 bytes, saved as `v1.` + base64url without padding (857 characters).

export const DOODLE_COLUMNS = 40;
export const DOODLE_ROWS = 64;
export const DOODLE_CELLS = DOODLE_COLUMNS * DOODLE_ROWS;

const BYTES = DOODLE_CELLS / 4;
const PATTERN = new RegExp(`^v1\\.[A-Za-z0-9_-]{${Math.ceil((BYTES * 8) / 6)}}$`);

/** Cells (2,560 numbers from 0 to 3) → the string `PATCH /api/me` takes as `avatar`. */
export function encodeDoodle(cells) {
  let binary = '';
  for (let i = 0; i < DOODLE_CELLS; i += 4) {
    binary += String.fromCharCode((cells[i] << 6) | (cells[i + 1] << 4) | (cells[i + 2] << 2) | cells[i + 3]);
  }
  return `v1.${btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}`;
}

/** A saved `avatar` string → its cells (a Uint8Array), or null when the server would reject it. */
export function decodeDoodle(value) {
  if (typeof value !== 'string' || !PATTERN.test(value)) return null;
  const binary = atob(value.slice(3).replace(/-/g, '+').replace(/_/g, '/'));
  const cells = new Uint8Array(DOODLE_CELLS);
  for (let i = 0; i < BYTES; i += 1) {
    const byte = binary.charCodeAt(i);
    cells.set([byte >> 6, (byte >> 4) & 3, (byte >> 2) & 3, byte & 3], i * 4);
  }
  // Like the server: only a string that re-encodes to itself, so the last character's unused bits must be zero
  return encodeDoodle(cells) === value ? cells : null;
}

const CELL = 100 / DOODLE_COLUMNS; // the grid covers a 100 × 160 box
const RADIUS = [0, 0.45, 0.8, 1.2]; // per dot size, in that box

/** One dot as an SVG path: a circle made of two arcs. Empty for a 0 cell. */
export function dotPath(column, row, size) {
  const r = RADIUS[size];
  if (!r) return '';
  return `M${((column + 0.5) * CELL - r).toFixed(2)} ${(row + 0.5) * CELL}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`;
}

export const MAX_MASKS = 300; // about 100 people in all three crops; older masks are dropped first
const masks = new Map(); // `<viewBox> <avatar>` → CSS image, or null; least recently used first

/**
 * A saved `avatar` → a CSS `url()` of its dots, cropped to `viewBox`, for `mask-image`: the element's background then
 * colours the dots, so they follow the theme. null when it isn't a valid doodle or has no dots there.
 * Built once per avatar and crop and reused, so the browser also keeps each drawn image: long lists stay smooth.
 */
export function doodleMask(avatar, viewBox = '0 0 100 160') {
  if (typeof avatar !== 'string') return null;
  const key = `${viewBox} ${avatar}`;
  if (masks.has(key)) {
    const mask = masks.get(key);
    masks.delete(key); // moved to the end: the most recently used
    masks.set(key, mask);
    return mask;
  }
  const cells = decodeDoodle(avatar);
  if (!cells) return null;
  const mask = buildMask(cells, viewBox);
  if (masks.size >= MAX_MASKS) masks.delete(masks.keys().next().value);
  masks.set(key, mask);
  return mask;
}

function buildMask(cells, viewBox) {
  const [left, top, width, height] = viewBox.split(' ').map(Number);
  let path = '';
  cells.forEach((size, i) => {
    const column = i % DOODLE_COLUMNS;
    const row = Math.floor(i / DOODLE_COLUMNS);
    const isInside = (column + 1) * CELL > left && column * CELL < left + width && (row + 1) * CELL > top && row * CELL < top + height;
    if (isInside) path += dotPath(column, row, size);
  });
  if (!path) return null;
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='${viewBox}'><path d='${path}'/></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}
