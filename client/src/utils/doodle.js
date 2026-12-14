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
