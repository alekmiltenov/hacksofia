import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { EVENT } from '../../config.js';
import { useEventContent } from '../../hooks/useEventContent.jsx';
import { useTheme } from '../../hooks/useTheme.jsx';
import { localized } from '../../i18n/format.js';
import { prefersReducedMotion } from '../../utils/seeded.js';
import { buildPhotoCache } from './fortPhoto.js';
import { drawFrame } from './whereRenderer.js';
import { dotPattern } from './whereMapDraw.js';
import { CAPTIONS, LOOP_END, STILL_TIME, captionAt, photoHoldEnd } from './whereTimeline.js';
import './WhereMap.css';

function readColours(el) {
  const css = getComputedStyle(el);
  const v = (name, fallback) => css.getPropertyValue(name).trim() || fallback;
  return { paper: v('--black', '#0B0B0B'), ink: v('--white', '#F2F2F2'), accent: v('--accent', '#F5C518'), labelFont: v('--font-mono', 'monospace') };
}

export default function WhereMap({ play }) {
  const { t, i18n } = useTranslation();
  const { theme } = useTheme();
  const { venue } = useEventContent();
  const wrapRef = useRef(null);
  const canvasRef = useRef(null);
  const state = useRef({ time: 0, running: false, raf: 0, start: 0, timer: 0, w: 0, h: 0, dpr: 1, caption: CAPTIONS[0].key });
  const [caption, setCaption] = useState(CAPTIONS[0].key);
  const labels = {
    earth: t('where.earth'),
    bulgaria: t('where.bulgaria'),
    sofia: t('where.sofia'),
    venue: EVENT.venue.name.toUpperCase(),
    address: localized(EVENT.venue, 'address').toUpperCase(),
  };
  state.current.labels = labels; // the draw loop reads the pin labels from here

  const syncMetrics = useCallback(() => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap) return false;
    const w = wrap.clientWidth;
    const h = wrap.clientHeight;
    const s = state.current;
    if (!w || !h) { s.w = s.h = 0; return false; }
    const mobile = window.matchMedia('(pointer: coarse), (max-width: 640px)').matches;
    const dpr = Math.min(mobile ? 1.25 : 2, window.devicePixelRatio || 1);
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
    if (!s.ctx) return false;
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
    if (s.w && s.h && s.ctx && s.photoCache) drawFrame(s.ctx, s, s.w, s.h, s.dpr, time, s.colours);
  }, []);

  const run = useCallback(() => {
    const s = state.current;
    if (s.running) return;
    if (prefersReducedMotion()) {
      s.time = STILL_TIME;
      render(STILL_TIME);
      setCaption('address');
      return;
    }
    s.running = true;
    s.start = performance.now() - s.time * 1000;
    const frame = (now) => {
      if (!s.running || !s.inView || document.hidden) return;
      s.time = Math.max(0, (now - s.start) / 1000) % LOOP_END;
      render(s.time);
      const key = captionAt(s.time);
      if (key !== s.caption) { s.caption = key; setCaption(key); }
      const holdEnd = photoHoldEnd(s.time);
      if (holdEnd) s.timer = setTimeout(() => { s.raf = requestAnimationFrame(frame); }, (holdEnd - s.time) * 1000);
      else s.raf = requestAnimationFrame(frame);
    };
    s.raf = requestAnimationFrame(frame);
  }, [render]);

  const pause = useCallback(() => {
    const s = state.current;
    if (s.running) s.time = Math.max(0, (performance.now() - s.start) / 1000) % LOOP_END;
    cancelAnimationFrame(s.raf);
    clearTimeout(s.timer);
    s.running = false;
  }, []);

  useEffect(() => {
    const s = state.current;
    const el = wrapRef.current;
    const sync = () => {
      if (!s.inView || document.hidden || !syncMetrics()) { pause(); return; }
      if (!s.running) render(s.time);
      if (play) run();
    };
    const checkView = () => {
      const rect = el.getBoundingClientRect();
      s.inView = rect.bottom > 0 && rect.top < window.innerHeight;
      sync();
    };
    const io = typeof IntersectionObserver === 'function' ? new IntersectionObserver(([entry]) => {
      s.inView = entry.isIntersecting;
      sync();
    }) : null;
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(sync) : null;
    io?.observe(el);
    ro?.observe(el);
    if (!io) {
      window.addEventListener('scroll', checkView, { passive: true });
      window.addEventListener('resize', checkView);
      checkView();
    } else {
      window.addEventListener('resize', sync);
      sync();
    }
    document.addEventListener('visibilitychange', sync);
    return () => {
      io?.disconnect();
      ro?.disconnect();
      window.removeEventListener('scroll', checkView);
      window.removeEventListener('resize', checkView);
      window.removeEventListener('resize', sync);
      document.removeEventListener('visibilitychange', sync);
      pause();
    };
  }, [play, render, run, pause, syncMetrics]);

  useEffect(() => {
    const s = state.current;
    if (s.inView && !document.hidden && syncMetrics()) render(s.time);
  }, [theme, i18n.language, render, syncMetrics]);

  return (
    <figure className="where">
      <span className="facts__label font-mono">{t('where.label')}</span>
      <div ref={wrapRef} className="where__map">
        <canvas ref={canvasRef} aria-hidden="true" />
        <p className="where__caption font-mono" aria-live="off">{labels[caption]}</p>
      </div>
      <figcaption className="where__text">
        <strong className="font-display">{(venue.name ?? t('event.venueTba')).toUpperCase()}</strong>
        <span className="font-mono">{[venue.address, venue.coordinates].filter(Boolean).join(' · ')}</span>
      </figcaption>
    </figure>
  );
}
