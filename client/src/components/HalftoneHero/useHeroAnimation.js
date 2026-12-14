import { useEffect, useRef } from 'react';
import { prefersReducedMotion } from '../../utils/seeded.js';
import { flowPhase } from '../../utils/theme.js';
import { createCanvasRenderer, createWebGLRenderer, coverLayout, fadeFromMask } from './halftoneRenderer.js';
import { createTitleDots, drawTitleDots } from './titleDots.js';
import { buildTitleMask } from './titleMask.js';

export function useHeroAnimation({ heroRef, canvasRef, fallbackRef, titleRef, titleCanvasRef, taglineRef, tilt, live, grid, visible }) {
  const update = useRef(null);

  useEffect(() => {
    const hero = heroRef.current;
    const canvas = canvasRef.current;
    const fallback = fallbackRef.current;
    const titleEl = titleRef.current;
    const titleCanvas = titleCanvasRef.current;
    const reduced = prefersReducedMotion();
    const touch = window.matchMedia('(pointer: coarse), (hover: none)').matches;
    const mobile = touch || window.matchMedia('(max-width: 640px)').matches;
    const quality = createQuality(mobile ? 1.25 : 2);
    const titleCtx = !reduced && typeof Path2D === 'function' ? titleCanvas.getContext('2d') : null;
    const titleDots = titleCtx ? createTitleDots('stack') : null;
    const titleBox = { left: 0, top: 0, width: 0 };
    const f = { pointer: { x: -9999, y: -9999, strength: 0 }, shift: { x: 0, y: 0 }, motion: reduced ? 0 : 1 };
    const titleFrame = { pointer: {} };
    const input = { x: 0, y: 0, held: false, targetX: 0, targetY: 0 };
    let renderer;
    let activeCanvas;
    let needsLayout = true;
    let needsSize = true;
    let onScreen = false;
    let rect;
    let frameId = 0;
    let lastTitle = -Infinity;
    let lastDraw = -Infinity;
    let lastTime = 0;
    let drawMs = 0;
    let skipFrame = false;
    let disposed = false;

    const wake = () => {
      if (onScreen && !document.hidden && !frameId) frameId = requestAnimationFrame(frame);
    };
    const invalidate = () => {
      rect = null;
      needsLayout = needsSize = true;
      wake();
    };
    const setRenderer = (webgl) => {
      renderer?.destroy?.();
      renderer = webgl ? createWebGLRenderer(canvas, grid) : null;
      activeCanvas = renderer ? canvas : fallback;
      renderer ??= createCanvasRenderer(fallback, grid);
      canvas.hidden = activeCanvas !== canvas;
      fallback.hidden = activeCanvas !== fallback;
      if (activeCanvas === canvas && fallback.width > 1) fallback.width = fallback.height = 1;
      needsSize = true;
      wake();
    };
    const onContextLost = (e) => { e.preventDefault(); setRenderer(false); };
    const onContextRestored = () => setRenderer(true);
    canvas.addEventListener('webglcontextlost', onContextLost);
    canvas.addEventListener('webglcontextrestored', onContextRestored);
    setRenderer(true);

    const syncLayout = () => {
      const width = hero.clientWidth;
      const height = hero.clientHeight;
      if (!width || !height) return false;
      if (width !== f.width || height !== f.height || needsLayout) {
        f.width = width;
        f.height = height;
        f.layout = coverLayout(width, height, grid.focusX);
        f.fade = fadeFromMask(buildTitleMask(hero, titleEl, taglineRef.current, width, height), width, height, f.layout);
        if (titleDots) placeTitleCanvas(hero, titleEl, titleCanvas, titleBox);
        needsLayout = false;
      }
      return true;
    };
    const syncSize = () => {
      const base = Math.min(window.devicePixelRatio || 1, quality.cap);
      f.dpr = quality.level >= 1 ? Math.min(1, base) : base;
      const resize = (el, w, h) => {
        if (el.width !== w) el.width = w;
        if (el.height !== h) el.height = h;
      };
      resize(activeCanvas, Math.max(1, Math.round(f.width * f.dpr)), Math.max(1, Math.round(f.height * f.dpr)));
      if (titleBox.width) {
        resize(titleCanvas, Math.max(1, Math.round(titleBox.width * f.dpr)), Math.max(1, Math.round(titleBox.height * f.dpr)));
        lastTitle = -Infinity;
      }
      needsSize = false;
    };

    function frame(now) {
      frameId = 0;
      if (!onScreen || document.hidden) return;
      if (!reduced && lastTime && quality.sample(now - lastTime, drawMs)) needsSize = true;
      lastTime = now;
      if (!reduced && !needsSize && (mobile || quality.level >= 2)) {
        const elapsed = now - lastDraw;
        const giveBrowserTime = quality.level >= 2 && skipFrame;
        skipFrame = false;
        if (elapsed < 31 || giveBrowserTime) { wake(); return; }
      }
      if ((needsLayout || needsSize) && !syncLayout()) return;
      if (needsSize) syncSize();
      const started = performance.now();

      f.time = now / 1000;
      f.ink = live.current.dots;
      f.inkFlow = live.current.flow && !reduced && f.ink.length > 1 ? flowPhase(f.time) : null;
      const sinceFlash = now - (live.current.flashedAt ?? -Infinity);
      f.glitch = !reduced && sinceFlash < 260;
      f.glitchSeed = f.glitch ? Math.floor(sinceFlash / 40) : 0;
      f.whiteFlash = f.glitch && sinceFlash < 60;
      f.lite = renderer?.kind === 'canvas2d' && quality.level >= 2;
      if (!reduced) steerPointer(f, input, tilt.current, touch, Math.min(50, now - lastDraw));
      renderer?.draw(f);
      const titleChanged = titleFrame.ink !== live.current.titleInk;
      if (titleDots && titleBox.width && (titleChanged || f.glitch || now - lastTitle >= (mobile || quality.level ? 31 : 0))) {
        titleFrame.cssWidth = titleBox.width;
        titleFrame.dpr = f.dpr;
        titleFrame.time = f.time;
        titleFrame.ink = live.current.titleInk;
        titleFrame.glitch = f.glitch;
        titleFrame.glitchSeed = f.glitchSeed;
        titleFrame.pointer.x = f.pointer.x - titleBox.left;
        titleFrame.pointer.y = f.pointer.y - titleBox.top;
        titleFrame.pointer.strength = f.pointer.strength;
        drawTitleDots(titleCtx, titleDots, titleFrame);
        if (lastTitle === -Infinity) titleEl.classList.add('hero__title--live');
        lastTitle = now;
      }
      lastDraw = now;
      skipFrame = true;
      drawMs = performance.now() - started;
      if (!reduced && (renderer || titleDots)) wake();
    }

    const move = (e) => {
      if (reduced || !onScreen || document.hidden) return;
      rect ??= hero.getBoundingClientRect();
      input.targetX = e.clientX - rect.left;
      input.targetY = e.clientY - rect.top;
      if (!input.held) { input.x = input.targetX; input.y = input.targetY; }
      input.held = true;
    };
    const release = () => { input.held = false; };
    const clearRect = () => { rect = null; };
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(invalidate) : null;
    ro?.observe(hero);
    if (taglineRef.current) ro?.observe(taglineRef.current); // the dates in it can arrive after the first draw
    window.addEventListener('resize', invalidate);
    window.addEventListener('scroll', clearRect, { capture: true, passive: true });
    hero.addEventListener('pointermove', move);
    hero.addEventListener('pointerleave', release);
    hero.addEventListener('pointercancel', release);
    hero.addEventListener('pointerup', releaseTouch);
    document.fonts?.ready.then(() => { if (!disposed) invalidate(); });

    function releaseTouch(e) { if (e.pointerType === 'touch') release(); }
    update.current = (visible) => {
      onScreen = visible;
      if (visible) {
        wake();
      } else {
        cancelAnimationFrame(frameId);
        frameId = lastTime = drawMs = 0;
        skipFrame = false;
        lastDraw = -Infinity;
        quality.resetSamples();
        release();
      }
    };
    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      ro?.disconnect();
      window.removeEventListener('resize', invalidate);
      window.removeEventListener('scroll', clearRect, true);
      hero.removeEventListener('pointermove', move);
      hero.removeEventListener('pointerleave', release);
      hero.removeEventListener('pointercancel', release);
      hero.removeEventListener('pointerup', releaseTouch);
      canvas.removeEventListener('webglcontextlost', onContextLost);
      canvas.removeEventListener('webglcontextrestored', onContextRestored);
      renderer?.destroy?.();
      titleEl.classList.remove('hero__title--live');
      update.current = null;
    };
  }, [heroRef, canvasRef, fallbackRef, titleRef, titleCanvasRef, taglineRef, tilt, live, grid]);

  useEffect(() => { update.current?.(visible); });
}

function createQuality(cap) {
  let slow = 0;
  let fast = 0;
  const quality = {
    cap,
    level: 0,
    resetSamples() { slow = fast = 0; },
    sample(frameMs, drawMs) {
      if (frameMs > 500) { quality.resetSamples(); return false; }
      const isSlow = frameMs > 35 || drawMs > 12;
      slow = isSlow ? slow + frameMs : Math.max(0, slow - frameMs);
      fast = !isSlow && drawMs < 8 ? fast + frameMs : 0;
      const next = slow > 350 ? Math.min(2, quality.level + 1) : fast > 6000 ? Math.max(0, quality.level - 1) : quality.level;
      if (next === quality.level) return false;
      quality.level = next;
      quality.resetSamples();
      return true;
    },
  };
  return quality;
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

function steerPointer(f, input, tilt, touch, dt) {
  let strength = Number(input.held);
  if (!input.held && tilt.active) {
    input.targetX = f.width * (0.5 + tilt.x * 0.42);
    input.targetY = f.height * (0.5 + tilt.y * 0.4);
    strength = 1;
  } else if (!input.held && touch) {
    input.targetX = f.width * (0.55 + 0.33 * Math.sin(f.time * 0.31));
    input.targetY = f.height * (0.55 + 0.3 * Math.sin(f.time * 0.47 + 1));
    strength = 0.8;
  }
  const pace = dt / (1000 / 60);
  const positionEase = 1 - 0.88 ** pace;
  const shiftEase = 1 - 0.94 ** pace;
  input.x += (input.targetX - input.x) * positionEase;
  input.y += (input.targetY - input.y) * positionEase;
  f.pointer.x = input.x;
  f.pointer.y = input.y;
  f.pointer.strength += (strength - f.pointer.strength) * (1 - 0.95 ** pace);
  f.shift.x += ((tilt.active ? tilt.x * 6 : 0) - f.shift.x) * shiftEase;
  f.shift.y += ((tilt.active ? tilt.y * 4 : 0) - f.shift.y) * shiftEase;
}
