import { useEffect, useRef, useState } from 'react';
import { EVENT, HERO } from '../../config.js';
import { useTheme } from '../../hooks/useTheme.jsx';
import { useDeviceTilt, useTiltPermission } from '../../hooks/useDeviceTilt.js';
import { useEventContent } from '../../hooks/useEventContent.jsx';
import { prefersReducedMotion } from '../../utils/seeded.js';
import { flowPhase, heroColours, isAnimated, isMono } from '../../utils/theme.js';
import Logo from '../Logo/Logo.jsx';
import { createTitleDots, drawTitleDots } from './titleDots.js';
import { DOT_GRID } from './dotGrid.js';
import { createRenderer, fadeFromMask } from './halftoneRenderer.js';
import { buildTitleMask } from './titleMask.js';
import './HalftoneHero.css';

const isTouchDevice = () => window.matchMedia('(hover: none)').matches;

// The live halftone banner: dots sway, swell under the cursor / finger / phone tilt,
// and every few seconds the hero flashes and swaps ink and paper colours.
// The background is plain CSS (so gradients and their animation come free); the canvas only draws dots.
// `grid` is the dot picture (default: dotGrid.js, NDK). Other editions pass their own, e.g. dotGrid.nevsky.js.
export default function HalftoneHero({ onRegisterClick, grid = DOT_GRID }) {
  const { theme } = useTheme();
  const { dates, venue } = useEventContent();
  const [inverted, setInverted] = useState(false);
  const [glitching, setGlitching] = useState(false);

  const heroRef = useRef(null);
  const canvasRef = useRef(null);
  const titleRef = useRef(null);
  const titleCanvasRef = useRef(null);
  const taglineRef = useRef(null);
  const tilt = useDeviceTilt();
  const tiltPermission = useTiltPermission(); // iPhone: needs a tap before tilt works

  const colours = heroColours(theme, inverted);

  // Values the animation loop reads every frame without re-rendering React.
  const live = useRef({});
  live.current.dots = colours.dots;
  live.current.flow = isAnimated(theme);
  live.current.titleInk = colours.text;

  useHeroAnimation({ heroRef, canvasRef, titleRef, titleCanvasRef, taglineRef, tilt, live, grid });
  useFlashCycle({ live, setInverted, setGlitching, enabled: !isMono(theme) && !theme.banner && !prefersReducedMotion() });

  return (
    <section
      ref={heroRef}
      className={`hero${glitching ? ' hero--glitch' : ''}`}
      style={{ '--hero-bg': colours.background, '--hero-paper': colours.paper, '--hero-ink': colours.text, '--hero-outline': colours.outline }}
      aria-label={`${EVENT.name}, ${EVENT.durationHours} hour hackathon in ${EVENT.venue.city}`}
    >
      <canvas ref={canvasRef} className="hero__canvas" aria-hidden="true" />
      <div className="hero__heading">
        <h1 ref={titleRef} className="hero__title font-display">
          <span className="visually-hidden">{EVENT.name}</span>
          <Logo variant="stack" className="hero__logo" />
          <canvas ref={titleCanvasRef} className="hero__title-canvas" aria-hidden="true" />
        </h1>
        {/* one line on desktop, two real lines on phones (the dot mask follows real line breaks) */}
        <span ref={taglineRef} className="hero__tagline font-mono">
          <span>{EVENT.durationHours}H HACKATHON</span>
          <span className="hero__tagline-dot"> · </span>
          <span>{dates}</span>
        </span>
      </div>
      <div className="hero__footer">
        <button type="button" className="hero__cta font-display" onClick={onRegisterClick}>REGISTER YOUR TEAM →</button>
        {tiltPermission.needed && (
          <button type="button" className="hero__tilt font-mono" onClick={tiltPermission.request}>↻ TAP TO TILT</button>
        )}
        <span className="hero__location font-mono">
          {[venue.line.toUpperCase(), venue.coordinates].filter(Boolean).join(' · ')}
        </span>
      </div>
    </section>
  );
}

/** Pointer/tilt tracking, the title gap, adaptive quality and the requestAnimationFrame loop. */
function useHeroAnimation({ heroRef, canvasRef, titleRef, titleCanvasRef, taglineRef, tilt, live, grid }) {
  useEffect(() => {
    const hero = heroRef.current;
    const canvas = canvasRef.current;
    const renderer = createRenderer(canvas, grid);
    const reduced = prefersReducedMotion();
    const touch = isTouchDevice();

    // The title's own dots move too (drawn over the static SVG logo). Off with reduced motion.
    const titleEl = titleRef.current;
    const titleCanvas = titleCanvasRef.current;
    const titleCtx = !reduced && titleCanvas ? titleCanvas.getContext('2d') : null;
    const titleDots = titleCtx ? createTitleDots('stack') : null;
    const titleBox = { left: 0, top: 0, width: 0 };
    if (titleDots) titleEl.classList.add('hero__title--live');
    const placeTitleCanvas = (dpr) => {
      const svg = titleEl.querySelector('svg[data-logo]');
      if (!svg) return;
      const heroRect = hero.getBoundingClientRect();
      const titleRect = titleEl.getBoundingClientRect();
      const r = svg.getBoundingClientRect();
      Object.assign(titleBox, { left: r.left - heroRect.left, top: r.top - heroRect.top, width: r.width });
      Object.assign(titleCanvas.style, { left: `${r.left - titleRect.left}px`, top: `${r.top - titleRect.top}px`, width: `${r.width}px`, height: `${r.height}px` });
      titleCanvas.width = Math.round(r.width * dpr);
      titleCanvas.height = Math.round(r.height * dpr);
    };

    const pointer = { x: -9999, y: -9999, targetX: -9999, targetY: -9999, held: false, strength: 0 };
    const quality = { dprCap: 2, slowMs: 0, lite: false, halfRate: false };
    const shift = { x: 0, y: 0 };
    let visible = true;
    let fade = null;
    let maskNeedsUpdate = true;
    let lastTime = 0;
    let frameCount = 0;
    let frameId = 0;

    // --- input
    const movePointer = (clientX, clientY) => {
      const rect = hero.getBoundingClientRect();
      pointer.targetX = clientX - rect.left;
      pointer.targetY = clientY - rect.top;
      if (!pointer.held) Object.assign(pointer, { x: pointer.targetX, y: pointer.targetY });
      pointer.held = true;
    };
    const onMouseMove = (e) => movePointer(e.clientX, e.clientY);
    const onTouchMove = (e) => e.touches[0] && movePointer(e.touches[0].clientX, e.touches[0].clientY);
    const release = () => { pointer.held = false; };
    hero.addEventListener('mousemove', onMouseMove);
    hero.addEventListener('touchmove', onTouchMove, { passive: true });
    hero.addEventListener('mouseleave', release);
    hero.addEventListener('touchend', release);

    // --- only animate while the hero is on screen
    const observer = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; });
    observer.observe(hero);
    live.current.isVisible = () => visible;

    // --- rebuild the title gap after fonts load and after resizing stops
    const size = { width: Math.round(canvas.clientWidth), height: Math.round(canvas.clientHeight) };
    const resizeObserver = new ResizeObserver(() => {
      size.width = Math.round(canvas.clientWidth);
      size.height = Math.round(canvas.clientHeight);
      maskNeedsUpdate = true;
    });
    resizeObserver.observe(canvas);
    resizeObserver.observe(taglineRef.current); // the dates in it can arrive after the first draw
    let resizeTimer = 0;
    const onResize = () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(() => { maskNeedsUpdate = true; }, 150); };
    window.addEventListener('resize', onResize);
    document.fonts?.ready.then(() => { maskNeedsUpdate = true; });

    // Slower devices step down: lower resolution, then (2D only) fewer bigger dots, then 30 fps.
    // After ~0.6 s of mostly-slow frames we take the next step that actually changes something.
    const qualitySteps = [
      { applies: () => quality.dprCap > 1 && (window.devicePixelRatio || 1) > 1, apply: () => { quality.dprCap = 1; } },
      { applies: () => renderer.kind === 'canvas2d' && !quality.lite, apply: () => { quality.lite = true; } },
      { applies: () => !quality.halfRate, apply: () => { quality.halfRate = true; } },
    ];
    const adaptQuality = (time) => {
      const frameMs = lastTime ? time - lastTime : 16;
      lastTime = time;
      if (frameMs > 1000) return; // tab was in the background — not a slow device
      // > 40 ms = below ~25 fps. A steady 33 ms (iPhone Low Power Mode caps at 30 fps) is not a slow device.
      quality.slowMs = frameMs > 40 ? quality.slowMs + frameMs : Math.max(0, quality.slowMs - frameMs);
      if (quality.slowMs < 600) return;
      quality.slowMs = 0;
      qualitySteps.find((step) => step.applies())?.apply();
    };

    // Where the swollen spot goes: pointer > phone tilt > slow auto-wander on touch screens.
    const steerPointer = (time, width, height) => {
      const t = tilt.current;
      let goal = pointer.held ? 1 : 0;
      if (!pointer.held && t.active) {
        pointer.targetX = width * (0.5 + t.x * 0.42);
        pointer.targetY = height * (0.5 + t.y * 0.4);
        goal = 1;
      } else if (!pointer.held && touch && !reduced) {
        pointer.targetX = width * (0.55 + 0.33 * Math.sin(time * 0.31));
        pointer.targetY = height * (0.55 + 0.3 * Math.sin(time * 0.47 + 1));
        goal = 0.8;
      }
      pointer.x += (pointer.targetX - pointer.x) * 0.12;
      pointer.y += (pointer.targetY - pointer.y) * 0.12;
      pointer.strength += (goal - pointer.strength) * 0.05;
      // Gentle, smoothed parallax of the whole dot field with phone tilt (raw sensor values jitter).
      shift.x += ((t.active ? t.x * 6 : 0) - shift.x) * 0.06;
      shift.y += ((t.active ? t.y * 4 : 0) - shift.y) * 0.06;
    };

    const frame = (now) => {
      frameId = requestAnimationFrame(frame);
      if (!visible) { lastTime = 0; return; }
      adaptQuality(now);
      if (quality.halfRate && frameCount++ % 2) return;

      const { width, height } = size;
      if (!width || !height) return;
      const dpr = Math.min(quality.dprCap, window.devicePixelRatio || 1);
      if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
        canvas.width = Math.round(width * dpr);
        canvas.height = Math.round(height * dpr);
        maskNeedsUpdate = true;
      }
      if (maskNeedsUpdate) {
        fade = fadeFromMask(buildTitleMask(hero, titleRef.current, taglineRef.current, width, height), width, height, grid.focusX);
        if (titleDots) placeTitleCanvas(dpr);
        maskNeedsUpdate = false;
      }

      const time = now / 1000;
      const sinceFlash = performance.now() - (live.current.flashedAt ?? -1e9);
      steerPointer(time, width, height);
      renderer.draw({
        width, height, dpr, time,
        ink: live.current.dots,
        inkFlow: live.current.flow && !reduced ? flowPhase(time) : null,
        pointer: { x: pointer.x, y: pointer.y, strength: pointer.strength },
        shift,
        motion: reduced ? 0 : 1,
        glitch: !reduced && sinceFlash < 260,
        glitchSeed: Math.floor(sinceFlash / 40),
        whiteFlash: !reduced && sinceFlash < 60,
        fade,
        lite: quality.lite,
      });
      if (titleDots && titleBox.width) {
        drawTitleDots(titleCtx, titleDots, {
          cssWidth: titleBox.width, dpr, time,
          ink: live.current.titleInk,
          pointer: { x: pointer.x - titleBox.left, y: pointer.y - titleBox.top, strength: pointer.strength },
          glitch: sinceFlash < 260,
          glitchSeed: Math.floor(sinceFlash / 40),
        });
      }
    };
    frameId = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(frameId);
      clearTimeout(resizeTimer);
      observer.disconnect();
      resizeObserver.disconnect();
      window.removeEventListener('resize', onResize);
      hero.removeEventListener('mousemove', onMouseMove);
      hero.removeEventListener('touchmove', onTouchMove);
      hero.removeEventListener('mouseleave', release);
      hero.removeEventListener('touchend', release);
      renderer.destroy();
      titleEl?.classList.remove('hero__title--live');
    };
  }, [heroRef, canvasRef, titleRef, titleCanvasRef, taglineRef, tilt, live, grid]);
}

/** Every few seconds: white flash + glitch, swap colours, then flash back. */
function useFlashCycle({ live, setInverted, setGlitching, enabled }) {
  useEffect(() => {
    if (!enabled) {
      setInverted(false);
      setGlitching(false);
      return undefined;
    }
    const timers = new Set();
    const later = (fn, ms) => { const id = setTimeout(() => { timers.delete(id); fn(); }, ms); timers.add(id); };

    const flash = () => {
      live.current.flashedAt = performance.now();
      setGlitching(true);
      later(() => setInverted((v) => !v), 70);
      later(() => setGlitching(false), 240);
    };

    const cycle = setInterval(() => {
      const onScreen = live.current.isVisible?.() ?? true;
      if (!onScreen || document.hidden) return;
      flash();
      later(flash, HERO.invertedForMs);
    }, HERO.flashEverySeconds * 1000);

    return () => {
      clearInterval(cycle);
      timers.forEach(clearTimeout);
    };
  }, [live, setInverted, setGlitching, enabled]);
}
