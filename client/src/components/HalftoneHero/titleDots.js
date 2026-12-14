// Animated dots for the hero title (the Dissolve logo).
// The static SVG stays in the page for layout, screen readers and reduced motion; when motion is on,
// this draws the same letters on a small canvas over it in the hero's animation loop.

import { LOGOS } from '../Logo/logoData.js';

const FULL = 0.72; // a dot this big (× cell) overlaps its neighbours: reads as solid
const SWAY = 0.16; // row drift, × cell (matches background sway)
const BREATHE = 0.1; // ± size change over time
const SWELL_RADIUS_PX = 130; // same spot size as the background swell
const HEAL = 0.8; // how far dots in the spot grow back towards solid (0–1)

/** Parses the logo once: caches static solids + fixed dots as Path2Ds, leaving only moving dots per frame. */
export function createTitleDots(variant = 'stack') {
  const logo = LOGOS[variant];
  const [vx, vy, vw] = logo.viewBox.split(' ').map(Number);
  const solids = [...logo.mask.matchAll(/<polygon[^>]*points="([^"]+)"/g)].map((m) =>
    m[1].trim().split(/\s+/).map((pair) => pair.split(',').map(Number)),
  );
  const found = [...logo.mask.matchAll(/<circle cx="([-\d.]+)" cy="([-\d.]+)" r="([\d.]+)"/g)];

  const rows = [...new Set(found.map((m) => +m[2]))].sort((a, b) => a - b);
  let cell = Infinity;
  for (let i = 1; i < rows.length; i++) if (rows[i] - rows[i - 1] > 0.5) cell = Math.min(cell, rows[i] - rows[i - 1]);
  if (!Number.isFinite(cell)) cell = 8;

  const solidPath = new Path2D();
  for (const poly of solids) {
    solidPath.moveTo(poly[0][0], poly[0][1]);
    for (let i = 1; i < poly.length; i++) solidPath.lineTo(poly[i][0], poly[i][1]);
    solidPath.closePath();
  }
  const fixedDotsPath = new Path2D();
  const full = FULL * cell;
  const moving = [];
  for (const m of found) {
    const x = +m[1];
    const y = +m[2];
    const r0 = +m[3];
    const loose = Math.min(1, Math.max(0, (full - r0) / (full * 0.45)));
    if (loose <= 0) {
      fixedDotsPath.moveTo(x + r0, y);
      fixedDotsPath.arc(x, y, r0, 0, Math.PI * 2);
    } else {
      moving.push(x, y, r0, loose, Math.round(y / cell));
    }
  }

  return { vx, vy, vw, cell, solidPath, fixedDotsPath, moving: new Float32Array(moving), letters: new Path2D(logo.d) };
}

/** f = { cssWidth, dpr, time, ink, pointer: { x, y, strength }, glitch, glitchSeed } */
export function drawTitleDots(ctx, data, f) {
  const { vx, vy, vw, cell, solidPath, fixedDotsPath, moving, letters } = data;
  const k = f.cssWidth / vw;
  const s = k * f.dpr;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.setTransform(s, 0, 0, s, -vx * s, -vy * s);
  ctx.save();
  ctx.clip(letters);
  ctx.fillStyle = f.ink;
  ctx.fill(solidPath);
  ctx.fill(fixedDotsPath);

  ctx.beginPath();
  const full = FULL * cell;
  const hasPointer = f.pointer.strength > 0.002;
  const px = f.pointer.x / k + vx;
  const py = f.pointer.y / k + vy;
  const invR2 = 1 / ((SWELL_RADIUS_PX / k) ** 2);
  const tSway = f.time * 1.1;
  const tBreathe = f.time * 1.7;
  const swayAmp = SWAY * cell;
  let lastRow = -1;
  let rowSway = 0;
  let rowGlitch = 0;

  for (let i = 0; i < moving.length; i += 5) {
    const x = moving[i];
    const y = moving[i + 1];
    const r0 = moving[i + 2];
    const loose = moving[i + 3];
    const row = moving[i + 4];
    if (row !== lastRow) {
      lastRow = row;
      rowSway = Math.sin(tSway + row * 0.42) * swayAmp;
      rowGlitch = f.glitch && (row * 7919 + f.glitchSeed) % 9 < 2 ? (((row * 131) % 17) - 8) * 0.25 * cell : 0;
    }
    const cx = x + rowSway * loose + rowGlitch;
    let r = r0 * (1 + BREATHE * loose * Math.sin(tBreathe + cx * k * 0.012 + y * k * 0.021));
    if (hasPointer) {
      const dx = cx - px;
      const dy = y - py;
      const swell = f.pointer.strength * Math.exp(-(dx * dx + dy * dy) * invR2);
      r += (full - r) * swell * HEAL * loose;
    }
    if (r < 0.12) continue;
    ctx.moveTo(cx + r, y);
    ctx.arc(cx, y, r, 0, Math.PI * 2);
  }
  ctx.fill();
  ctx.restore();
}
