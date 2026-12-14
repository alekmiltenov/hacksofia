// Draws the halftone dots on a plain 2D canvas, for browsers without working WebGL.
// The frame it draws is described in halftoneGrid.js.
import { CELL, COLS, MAX_RADIUS, PUSH_PX, ROWS, SWAY_PX, SWELL_ADD_PX, SWELL_GROWTH, SWELL_RADIUS } from './halftoneGrid.js';

export function createCanvasRenderer(canvas, grid) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  let lastInk, lastFlow, lastWidth, lastDpr, fill;
  return {
    kind: 'canvas2d',
    draw(f) {
      ctx.setTransform(f.dpr, 0, 0, f.dpr, 0, 0);
      if (f.whiteFlash) {
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, f.width, f.height);
        return;
      }
      ctx.clearRect(0, 0, f.width, f.height);
      if (f.ink !== lastInk || f.inkFlow !== lastFlow || f.width !== lastWidth || f.dpr !== lastDpr) {
        fill = inkStyle(ctx, f);
        lastInk = f.ink;
        lastFlow = f.inkFlow;
        lastWidth = f.width;
        lastDpr = f.dpr;
      }
      ctx.fillStyle = fill;
      ctx.beginPath();
      const step = f.lite ? 2 : 1; // lite: every other row and column, with bigger dots
      for (let row = 0; row < ROWS; row += step) traceRow(ctx, f, grid.values, row, step);
      ctx.fill();
    },
  };
}

/** Adds one row of dots to the current path. */
function traceRow(ctx, f, values, row, step) {
  const { layout } = f;
  const scale = layout.scale;
  const y = layout.y - f.shift.y + (row * CELL + CELL / 2) * scale;
  if (y < -10 || y > f.height + 10) return;
  const grow = step === 2 ? 1.85 : 1;
  const maxR = CELL * MAX_RADIUS * scale * grow;
  const { x: px, y: py, strength } = f.pointer;
  const hasPointer = strength > 0.002;
  let sway = Math.sin(f.time * 1.1 + row * 0.42) * SWAY_PX * f.motion;
  if (f.glitch && (row * 7919 + f.glitchSeed) % 9 < 2) sway += (((row * 131) % 17) - 8) * 6;
  const left = layout.x - f.shift.x + ((row % 2 ? CELL / 2 : 0) + CELL / 2 + sway) * scale;
  const stride = CELL * scale;
  const first = Math.max(0, Math.ceil((-10 - left) / (stride * step)) * step);
  const end = Math.min(COLS, Math.floor((f.width + 10 - left) / stride) + 1);
  for (let col = first; col < end; col += step) {
    const i = row * COLS + col;
    const x = left + col * stride;
    const dx = x - px;
    const dy = y - py;
    const d2 = dx * dx + dy * dy;
    const swell = hasPointer ? strength * Math.exp(-d2 / (SWELL_RADIUS * SWELL_RADIUS)) : 0;
    const value = values[i];
    if (value < 0.02 && swell < 0.05) continue;
    const breathe = 1 + 0.12 * f.motion * Math.sin(f.time * 1.7 + x * 0.012 + y * 0.021);
    const fade = f.fade ? f.fade[i] : 1;
    const r = Math.min((value * CELL * 0.72 * breathe + swell * SWELL_ADD_PX) * (1 + SWELL_GROWTH * swell) * fade * scale * grow, maxR);
    if (r < 0.35) continue;
    const push = swell ? (swell * PUSH_PX) / (Math.sqrt(d2) + 1) : 0;
    ctx.moveTo(x + dx * push + r, y + dy * push);
    ctx.arc(x + dx * push, y + dy * push, r, 0, Math.PI * 2);
  }
}

/** 2D canvas fill: one colour, or a left-to-right gradient (slid along for animated themes, like the GL version). */
function inkStyle(ctx, f) {
  if (f.ink.length === 1) return f.ink[0];
  const start = f.inkFlow == null ? 0 : -2 * f.inkFlow * f.width;
  const end = f.inkFlow == null ? f.width : (3 - 2 * f.inkFlow) * f.width;
  const gradient = ctx.createLinearGradient(start, 0, end, 0);
  for (let i = 0; i < f.ink.length; i++) gradient.addColorStop(i / (f.ink.length - 1), f.ink[i]);
  return gradient;
}
