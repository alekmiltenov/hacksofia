// Keeps the hero's canvases in step with the page: which renderer draws, their layout and their pixel size.
// `loop` is the state object made in heroLoop.js.
import { createCanvasRenderer } from './canvasRenderer.js';
import { coverLayout, fadeFromMask } from './halftoneGrid.js';
import { buildTitleMask } from './titleMask.js';
import { createWebGLRenderer } from './webglRenderer.js';

/** Uses WebGL when asked and it works, else the 2D fallback canvas; only the canvas in use is shown. */
export function setRenderer(loop, webgl) {
  const { canvas, fallback } = loop.els;
  loop.renderer?.destroy?.();
  loop.renderer = webgl ? createWebGLRenderer(canvas, loop.grid) : null;
  loop.activeCanvas = loop.renderer ? canvas : fallback;
  loop.renderer ??= createCanvasRenderer(fallback, loop.grid);
  canvas.hidden = loop.activeCanvas !== canvas;
  fallback.hidden = loop.activeCanvas !== fallback;
  if (loop.activeCanvas === canvas && fallback.width > 1) fallback.width = fallback.height = 1; // frees the 2D canvas memory
  loop.needsSize = true;
}

/** Re-measures the hero and the title gap; false while the hero has no size yet. */
export function syncLayout(loop) {
  const { hero, titleEl, titleCanvas, tagline } = loop.els;
  const { f } = loop;
  const width = hero.clientWidth;
  const height = hero.clientHeight;
  if (!width || !height) return false;
  if (width !== f.width || height !== f.height || loop.needsLayout) {
    f.width = width;
    f.height = height;
    f.layout = coverLayout(width, height, loop.grid.focusX);
    f.fade = fadeFromMask(buildTitleMask(hero, titleEl, tagline, width, height), width, height, f.layout);
    if (loop.title.dots) placeTitleCanvas(hero, titleEl, titleCanvas, loop.title.box);
    loop.needsLayout = false;
  }
  return true;
}

/** Sets the canvases' pixel size from the hero size, the device pixel ratio and the quality level. */
export function syncSize(loop) {
  const { f, quality, title } = loop;
  const base = Math.min(window.devicePixelRatio || 1, quality.cap);
  f.dpr = quality.level >= 1 ? Math.min(1, base) : base;
  resize(loop.activeCanvas, f.width * f.dpr, f.height * f.dpr);
  if (title.box.width) {
    resize(loop.els.titleCanvas, title.box.width * f.dpr, title.box.height * f.dpr);
    title.lastDraw = -Infinity;
  }
  loop.needsSize = false;
}

// Only touches width/height when they change: setting them clears the canvas.
function resize(canvas, width, height) {
  const w = Math.max(1, Math.round(width));
  const h = Math.max(1, Math.round(height));
  if (canvas.width !== w) canvas.width = w;
  if (canvas.height !== h) canvas.height = h;
}

function placeTitleCanvas(hero, title, canvas, box) {
  const svg = title.querySelector('svg[data-logo]');
  if (!svg) return;
  const heroRect = hero.getBoundingClientRect();
  const titleRect = title.getBoundingClientRect();
  const r = svg.getBoundingClientRect();
  Object.assign(box, { left: r.left - heroRect.left, top: r.top - heroRect.top, width: r.width, height: r.height });
  Object.assign(canvas.style, { left: `${r.left - titleRect.left}px`, top: `${r.top - titleRect.top}px`, width: `${r.width}px`, height: `${r.height}px` });
}
