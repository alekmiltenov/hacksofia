// The dot grid shared by both halftone renderers (webglRenderer.js and canvasRenderer.js).
// Each renderer draws the dots on a transparent canvas (the hero's CSS background shows through).
// The hero owns the canvas and calls renderer.draw(frame) and renderer.destroy(). `grid` is a dot picture made by scripts/make-dot-grid.py (dotGrid.js is the default).
//
// frame = {
//   width, height, dpr, layout,        canvas size in CSS px and pixel ratio
//   time,                      seconds, drives the gentle sway
//   ink,                       1–3 '#rrggbb' dot colours; several = a gradient from left to right
//   inkFlow,                   null, or 0..1 to slide the gradient (animated themes, matches the CSS flow)
//   pointer: { x, y, strength },  swollen spot (mouse, finger, tilt or auto-wander)
//   shift: { x, y },           small parallax shift (phone tilt)
//   motion,                    1 = animate, 0 = still (reduced motion)
//   glitch, glitchSeed,        short row-jump effect during the flash
//   whiteFlash,                paint the whole canvas white this frame
//   fade,                      Float32Array, per-dot size factor (0..1) for the gap around the title
//   lite,                      draw fewer, bigger dots (very slow devices, 2D only)
// }

import { DOT_GRID } from './dotGrid.js';

// Every grid made by the script has the same shape, so the shape is shared; only the dot values differ.
export const { cols: COLS, rows: ROWS, cell: CELL } = DOT_GRID;
export const DOT_COUNT = COLS * ROWS;
const DEFAULT_FOCUS_X = 640; // design-space x kept in view on narrow screens (a grid can set its own focusX)

export const SWAY_PX = 2.4; // how far rows drift sideways
export const SWELL_RADIUS = 130; // size of the swollen spot, px
export const SWELL_GROWTH = 0.5; // dots in the spot grow up to 50%...
export const SWELL_ADD_PX = 0.9; // ...plus this much, so even light dots show up
export const MAX_RADIUS = 0.87; // biggest dot, as a share of the grid cell: keeps the spot from merging into solid black
export const PUSH_PX = 7; // how far dots get pushed away from the spot

// Design-space position of every dot: x, y, row.
export const DOT_POSITIONS = new Float32Array(DOT_COUNT * 3);
for (let i = 0; i < DOT_COUNT; i++) {
  const row = Math.floor(i / COLS);
  DOT_POSITIONS[i * 3] = (i % COLS) * CELL + (row % 2 ? CELL / 2 : 0) + CELL / 2;
  DOT_POSITIONS[i * 3 + 1] = row * CELL + CELL / 2;
  DOT_POSITIONS[i * 3 + 2] = row;
}

/** Fits the 1200x480 design over the hero like CSS "cover", keeping the picture's focus point in view. */
export function coverLayout(width, height, focusX = DEFAULT_FOCUS_X) {
  const scale = Math.max(width / DOT_GRID.width, height / DOT_GRID.height) * 1.03;
  const x = Math.min(0, Math.max(width - DOT_GRID.width * scale, width * 0.6 - focusX * scale));
  const y = Math.min(0, Math.max(height - DOT_GRID.height * scale, (height - DOT_GRID.height * scale) / 2));
  return { scale, x, y };
}

/** Per-dot size factor from the alpha channel of the knockout mask. */
export function fadeFromMask(mask, width, height, layout) {
  if (!mask) return null;
  const fade = new Float32Array(DOT_COUNT);
  for (let i = 0; i < DOT_COUNT; i++) {
    const x = Math.floor(layout.x + DOT_POSITIONS[i * 3] * layout.scale);
    const y = Math.floor(layout.y + DOT_POSITIONS[i * 3 + 1] * layout.scale);
    const inside = x >= 0 && x < width && y >= 0 && y < height;
    fade[i] = inside ? 1 - mask[(y * width + x) * 4 + 3] / 255 : 1;
  }
  return fade;
}
