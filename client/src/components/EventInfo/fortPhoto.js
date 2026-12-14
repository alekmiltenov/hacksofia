// Cached renderer for the closing Capital Fort halftone dot photo.
// Pre-renders the settled photo onto an off-screen bitmap and sorts visible dots by distance from
// the centre so the outward-grow ripple only draws vector arcs on the narrow active wavefront ring.

import { FORT_PHOTO } from './mapData.js';

const LEVELS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const ease = (x) => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2);

const PHOTO_DOTS = (() => {
  const { cols, rows, data } = FORT_PHOTO;
  const out = [];
  for (let r = 0; r < rows; r++) {
    for (let q = 0; q < cols; q++) {
      const v = LEVELS.indexOf(data[r * cols + q]) / 61;
      if (v >= 0.04) out.push(q, r, v);
    }
  }
  return new Float32Array(out);
})();

export function buildPhotoCache(w, h, dpr, colours) {
  const { cols, rows } = FORT_PHOTO;
  const cell = Math.max(w / (cols - 0.5), h / (rows - 1));
  const ox = (w - cell * (cols - 0.5)) / 2;
  const oy = (h - cell * (rows - 1)) / 2;
  const px = w / 2;
  const py = h / 2;
  const far = Math.hypot(w, h);

  const canvas = document.createElement('canvas');
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  const g = canvas.getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.fillStyle = colours.accent;
  g.fillRect(0, 0, w, h);
  g.fillStyle = colours.paper;
  g.beginPath();

  const count = PHOTO_DOTS.length / 3;
  const items = new Array(count);
  for (let i = 0, j = 0; i < PHOTO_DOTS.length; i += 3, j++) {
    const q = PHOTO_DOTS[i];
    const r = PHOTO_DOTS[i + 1];
    const x = ox + q * cell + (r % 2 ? cell / 2 : 0);
    const y = oy + r * cell;
    const rad = PHOTO_DOTS[i + 2] * cell * 0.62;
    items[j] = { x, y, rad, dist: Math.hypot(x - px, y - py) };
    if (rad >= 0.3) {
      g.moveTo(x + rad, y);
      g.arc(x, y, rad, 0, Math.PI * 2);
    }
  }
  g.fill();

  items.sort((a, b) => a.dist - b.dist);
  const sorted = new Float32Array(count * 4);
  for (let j = 0; j < count; j++) {
    const it = items[j];
    sorted[j * 4] = it.x;
    sorted[j * 4 + 1] = it.y;
    sorted[j * 4 + 2] = it.rad;
    sorted[j * 4 + 3] = it.dist;
  }
  return { canvas, sorted, count, far, px, py };
}

function lowerBound(sorted, count, target) {
  let lo = 0;
  let hi = count;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (sorted[mid * 4 + 3] < target) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

export function drawPhoto(ctx, w, h, dpr, photo, colours, cache) {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (photo >= 1) {
    ctx.globalAlpha = 1;
    ctx.drawImage(cache.canvas, 0, 0, w, h);
    return;
  }

  ctx.globalAlpha = ease(clamp(photo * 1.6));
  ctx.fillStyle = colours.accent;
  ctx.fillRect(0, 0, w, h);
  ctx.globalAlpha = 1;

  const { sorted, count, far, px, py } = cache;
  const fullDist = Math.max(0, ((photo * 1.9 - 1) / 0.9) * far);
  const edgeDist = Math.min(far, ((photo * 1.9) / 0.9) * far);

  if (fullDist > 1) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(px, py, fullDist, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(cache.canvas, 0, 0, w, h);
    ctx.restore();
  }

  const start = lowerBound(sorted, count, fullDist);
  const end = lowerBound(sorted, count, edgeDist);
  if (end > start) {
    ctx.fillStyle = colours.paper;
    ctx.beginPath();
    for (let j = start; j < end; j++) {
      const o = j * 4;
      const rad = sorted[o + 2] * ease(clamp(photo * 1.9 - (sorted[o + 3] / far) * 0.9));
      if (rad < 0.3) continue;
      ctx.moveTo(sorted[o] + rad, sorted[o + 1]);
      ctx.arc(sorted[o], sorted[o + 1], rad, 0, Math.PI * 2);
    }
    ctx.fill();
  }
}
