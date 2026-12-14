import { useCallback, useEffect, useRef, useState } from 'react';
import { EVENT } from '../../config.js';
import { useEventContent } from '../../hooks/useEventContent.jsx';
import { useTheme } from '../../hooks/useTheme.jsx';
import { prefersReducedMotion } from '../../utils/seeded.js';
import { buildPhotoCache } from './fortPhoto.js';
import { CAPTIONS, LOOP_END, STILL_TIME, captionAt, dotPattern, drawFrame } from './whereRenderer.js';
import './WhereMap.css';

function readColours(el) {
  const css = getComputedStyle(el);
  const v = (name, fallback) => css.getPropertyValue(name).trim() || fallback;
  return { paper: v('--black', '#0B0B0B'), ink: v('--white', '#F2F2F2'), accent: v('--accent', '#F5C518') };
}

export default function WhereMap({ play }) {
  const { theme } = useTheme();
  const { venue } = useEventContent();
  const wrapRef = useRef(null);
  const canvasRef = useRef(null);
  const state = useRef({ time: 0, running: false, raf: 0, start: 0, w: 0, h: 0, dpr: 1 });
  const [caption, setCaption] = useState(CAPTIONS[0].text);

  const syncMetrics = useCallback(() => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap) return false;
    const w = wrap.clientWidth;
    const h = wrap.clientHeight;
    if (!w || !h) return false;
    const touch = window.matchMedia('(hover: none)').matches;
    const dpr = Math.min(touch ? 1.5 : 2, window.devicePixelRatio || 1);
    const s = state.current;
    const pw = Math.round(w * dpr);
    const ph = Math.round(h * dpr);
    if (canvas.width !== pw || canvas.height !== ph) {
      canvas.width = pw;
      canvas.height = ph;
      s.lastMapKey = '';
      s.photoKey = '';
    }
    if (!s.buffer) s.buffer = document.createElement('canvas');
    if (s.buffer.width !== pw || s.buffer.height !== ph) {
      s.buffer.width = pw;
      s.buffer.height = ph;
      s.lastMapKey = '';
    }
    s.w = w;
    s.h = h;
    s.dpr = dpr;
    s.ctx ??= canvas.getContext('2d', { alpha: false });
    const colours = readColours(wrap);
    const coloursKey = `${colours.paper}${colours.ink}${colours.accent}${dpr}`;
    if (s.coloursKey !== coloursKey) {
      s.colours = colours;
      s.patterns = { ink: dotPattern(s.ctx, colours.ink, dpr), paper: dotPattern(s.ctx, colours.paper, dpr, 5, 1.3) };
      s.coloursKey = coloursKey;
      s.lastMapKey = '';
      s.photoKey = '';
    }
    const photoKey = `${w}x${h}@${dpr}:${colours.accent}:${colours.paper}`;
    if (s.photoKey !== photoKey) {
      s.photoCache = buildPhotoCache(w, h, dpr, colours);
      s.photoKey = photoKey;
    }
    return true;
  }, []);

  const render = useCallback((time) => {
    const s = state.current;
    if ((!s.w || !s.colours || !s.photoCache) && !syncMetrics()) return;
    drawFrame(s.ctx, s, s.w, s.h, s.dpr, time, s.colours);
  }, [syncMetrics]);

  const run = useCallback(() => {
    const s = state.current;
    if (s.running) return;
    if (prefersReducedMotion()) {
      s.time = STILL_TIME;
      render(STILL_TIME);
      setCaption(EVENT.venue.address.toUpperCase());
      return;
    }
    s.running = true;
    s.start = performance.now() - s.time * 1000;
    let shown = '';
    const frame = (now) => {
      let t = Math.max(0, (now - s.start) / 1000);
      if (t >= LOOP_END) { s.start += LOOP_END * 1000; t -= LOOP_END; }
      s.time = t;
      render(t);
      const text = captionAt(t);
      if (text !== shown) { shown = text; setCaption(text); }
      s.raf = requestAnimationFrame(frame);
    };
    s.raf = requestAnimationFrame(frame);
  }, [render]);

  const pause = useCallback(() => {
    const s = state.current;
    cancelAnimationFrame(s.raf);
    s.running = false;
  }, []);

  useEffect(() => {
    syncMetrics();
    render(state.current.time);
    if (!play) return undefined;
    run();
    const el = wrapRef.current;
    const io = 'IntersectionObserver' in window
      ? new IntersectionObserver(([entry]) => { state.current.inView = entry.isIntersecting; if (entry.isIntersecting && !document.hidden) run(); else pause(); })
      : null;
    io?.observe(el);
    state.current.inView = true;
    const onVisibility = () => (document.hidden ? pause() : state.current.inView && run());
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      io?.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
      pause();
    };
  }, [play, run, pause, render, syncMetrics]);

  useEffect(() => {
    const s = state.current;
    syncMetrics();
    if (!s.running) render(s.time);
    const ro = new ResizeObserver(() => {
      syncMetrics();
      if (!s.running) render(s.time);
    });
    ro.observe(wrapRef.current);
    return () => ro.disconnect();
  }, [theme, render, syncMetrics]);

  return (
    <figure className="where">
      <span className="facts__label font-mono">WHERE</span>
      <div ref={wrapRef} className="where__map">
        <canvas ref={canvasRef} aria-hidden="true" />
        <p className="where__caption font-mono" aria-live="off">{caption}</p>
      </div>
      <figcaption className="where__text">
        <strong className="font-display">{(venue.name ?? 'Venue to be announced').toUpperCase()}</strong>
        <span className="font-mono">{[venue.address, venue.coordinates].filter(Boolean).join(' · ')}</span>
      </figcaption>
    </figure>
  );
}
