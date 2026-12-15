import { DOODLE_CELLS, DOODLE_COLUMNS } from './doodle.js';

// The team page's head-and-shoulders figure, in a 100 × 160 box. The doodle grid covers the same box.
export const FIGURE_PATH = 'M50 15a21 21 0 1 1 0 42a21 21 0 1 1 0-42Z M4 160C4 100 22 64 50 64s46 36 46 96Z';
// The head's square, for round avatars
export const HEAD_BOX = '22 8 56 56';
// The head and shoulders, for the badge photo
export const BUST_BOX = '10 8 80 80';

const CELL = 100 / DOODLE_COLUMNS;

/** The plain figure as a doodle: medium dots inside the outline, small ones fading out near the bottom. */
export function silhouetteDoodle() {
  const cells = new Uint8Array(DOODLE_CELLS);
  cells.forEach((_, i) => {
    const x = (i % DOODLE_COLUMNS + 0.5) * CELL;
    const y = (Math.floor(i / DOODLE_COLUMNS) + 0.5) * CELL;
    if (isInFigure(x, y)) cells[i] = y > 120 ? 1 : 2;
  });
  return cells;
}

function isInFigure(x, y) {
  if ((x - 50) ** 2 + (y - 36) ** 2 <= 21 ** 2) return true; // the head
  return y >= 64 && Math.abs(x - 50) <= 50 - shoulderX(y);
}

// The left edge of the shoulders at height y: the curve from (4,160) to (50,64), found by halving
// (it only ever rises, so each y has one point).
function shoulderX(y) {
  let low = 0;
  let high = 1;
  for (let step = 0; step < 20; step += 1) {
    const t = (low + high) / 2;
    if (bezier(t, 160, 100, 64, 64) > y) low = t;
    else high = t;
  }
  return bezier(low, 4, 4, 22, 50);
}

function bezier(t, p0, p1, p2, p3) {
  const u = 1 - t;
  return u * u * u * p0 + 3 * u * u * t * p1 + 3 * u * t * t * p2 + t * t * t * p3;
}
