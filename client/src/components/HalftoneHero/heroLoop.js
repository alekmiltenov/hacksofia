// The hero's draw loop. It runs only while the hero is on screen and the tab is visible,
// and with reduced motion it draws one still frame per wake-up.
import { prefersReducedMotion } from '../../utils/seeded.js';
import { flowPhase } from '../../utils/theme.js';
import { setRenderer, syncLayout, syncSize } from './heroCanvas.js';
import { listenPointer, steerPointer } from './heroPointer.js';
import { createQuality } from './heroQuality.js';
import { createTitleDots, drawTitleDots } from './titleDots.js';

/** els = { hero, canvas, fallback, titleEl, titleCanvas, tagline }. Returns { setVisible, invalidate, destroy }. */
export function createHeroLoop(els, { tilt, live, grid }) {
  const reduced = prefersReducedMotion();
  const touch = window.matchMedia('(pointer: coarse), (hover: none)').matches;
  const mobile = touch || window.matchMedia('(max-width: 640px)').matches;
  const titleCtx = !reduced && typeof Path2D === 'function' ? els.titleCanvas.getContext('2d') : null;
  const loop = {
    els, tilt, live, grid, reduced, touch, mobile,
    quality: createQuality(mobile ? 1.25 : 2),
    f: { pointer: { x: -9999, y: -9999, strength: 0 }, shift: { x: 0, y: 0 }, motion: reduced ? 0 : 1 },
    input: { x: 0, y: 0, held: false, targetX: 0, targetY: 0 },
    title: { ctx: titleCtx, dots: titleCtx ? createTitleDots('stack') : null, box: { left: 0, top: 0, width: 0 }, frame: { pointer: {} }, lastDraw: -Infinity },
    renderer: null,
    activeCanvas: null,
    needsLayout: true,
    needsSize: true,
    onScreen: false,
    frameId: 0,
    lastTime: 0,
    lastDraw: -Infinity,
    drawMs: 0,
  };
  loop.tick = (now) => frame(loop, now);
  loop.pointer = listenPointer(els.hero, loop.input, () => !reduced && loop.onScreen && !document.hidden);
  const onContextLost = (e) => { e.preventDefault(); setRenderer(loop, false); wake(loop); };
  const onContextRestored = () => { setRenderer(loop, true); wake(loop); };
  els.canvas.addEventListener('webglcontextlost', onContextLost);
  els.canvas.addEventListener('webglcontextrestored', onContextRestored);
  setRenderer(loop, true);

  return {
    setVisible(visible) {
      loop.onScreen = visible;
      if (visible) { wake(loop); return; }
      cancelAnimationFrame(loop.frameId);
      loop.frameId = loop.lastTime = loop.drawMs = 0;
      loop.lastDraw = -Infinity;
      loop.quality.resetSamples();
      loop.pointer.release();
    },
    invalidate() {
      loop.pointer.clearRect();
      loop.needsLayout = loop.needsSize = true;
      wake(loop);
    },
    destroy() {
      cancelAnimationFrame(loop.frameId);
      loop.pointer.stop();
      els.canvas.removeEventListener('webglcontextlost', onContextLost);
      els.canvas.removeEventListener('webglcontextrestored', onContextRestored);
      loop.renderer?.destroy?.();
      els.titleEl.classList.remove('hero__title--live');
    },
  };
}

function wake(loop) {
  if (loop.onScreen && !document.hidden && !loop.frameId) loop.frameId = requestAnimationFrame(loop.tick);
}

function frame(loop, now) {
  loop.frameId = 0;
  if (!loop.onScreen || document.hidden) return;
  const { quality, reduced } = loop;
  if (!reduced && loop.lastTime && quality.sample(now - loop.lastTime, loop.drawMs)) loop.needsSize = true;
  loop.lastTime = now;
  // Phones and the cheapest level draw at most ~30 fps. A frame is skipped only if the last draw was under 31 ms ago,
  // so a browser that already runs at 30 fps or slower draws every frame it gets.
  if (!reduced && !loop.needsSize && (loop.mobile || quality.level >= 2) && now - loop.lastDraw < 31) {
    wake(loop);
    return;
  }
  if ((loop.needsLayout || loop.needsSize) && !syncLayout(loop)) return;
  if (loop.needsSize) syncSize(loop);
  const started = performance.now();
  updateFrame(loop, now);
  loop.renderer?.draw(loop.f);
  drawTitle(loop, now);
  loop.lastDraw = now;
  loop.drawMs = performance.now() - started;
  if (!reduced && (loop.renderer || loop.title.dots)) wake(loop);
}

function updateFrame(loop, now) {
  const { f, live, reduced } = loop;
  f.time = now / 1000;
  f.ink = live.current.dots;
  f.inkFlow = live.current.flow && !reduced && f.ink.length > 1 ? flowPhase(f.time) : null;
  const sinceFlash = now - (live.current.flashedAt ?? -Infinity);
  f.glitch = !reduced && sinceFlash < 260;
  f.glitchSeed = f.glitch ? Math.floor(sinceFlash / 40) : 0;
  f.whiteFlash = f.glitch && sinceFlash < 60;
  f.lite = loop.renderer?.kind === 'canvas2d' && loop.quality.level >= 2;
  if (!reduced) steerPointer(f, loop.input, loop.tilt.current, loop.touch, Math.min(50, now - loop.lastDraw));
}

// The title's own dots: redrawn when the ink changes, during a flash, and otherwise at most ~30 fps on phones and lower levels.
function drawTitle(loop, now) {
  const { f, title } = loop;
  const ink = loop.live.current.titleInk;
  const minGap = loop.mobile || loop.quality.level ? 31 : 0;
  if (!title.dots || !title.box.width) return;
  if (title.frame.ink === ink && !f.glitch && now - title.lastDraw < minGap) return;
  const tf = title.frame;
  tf.cssWidth = title.box.width;
  tf.dpr = f.dpr;
  tf.time = f.time;
  tf.ink = ink;
  tf.glitch = f.glitch;
  tf.glitchSeed = f.glitchSeed;
  tf.pointer.x = f.pointer.x - title.box.left;
  tf.pointer.y = f.pointer.y - title.box.top;
  tf.pointer.strength = f.pointer.strength;
  drawTitleDots(title.ctx, title.dots, tf);
  if (title.lastDraw === -Infinity) loop.els.titleEl.classList.add('hero__title--live');
  title.lastDraw = now;
}
