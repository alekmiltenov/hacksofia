import { useEffect, useState } from 'react';
import { prefersReducedMotion } from '../utils/seeded.js';
import { subscribeToTilt } from './useDeviceTilt.js';

const MIN_CHANGE = 0.01;
const activeEffects = new Set();
let frame = 0;

function step() {
  frame = 0;
  // Mouse tracking can read layout. Finish those reads before any effect writes CSS.
  for (const effect of activeEffects) effect.read();
  for (const effect of activeEffects) if (!effect.write()) activeEffects.delete(effect);
  if (activeEffects.size) frame = requestAnimationFrame(step);
}

const clamp = (v) => Math.max(-1, Math.min(1, v));

// CSS drives the visual effect from --lean-x and --lean-y, without React updates.
export function useTiltEffect({ track } = {}) {
  // A callback ref: the element can appear after the first render, such as once a page has loaded
  const [el, setEl] = useState(null);

  useEffect(() => {
    const area = track?.current ?? el;
    if (!el || prefersReducedMotion()) return undefined;

    let inView = typeof IntersectionObserver !== 'function';
    let unsubscribe;
    let input = null;
    let phone = null;
    let rect;
    let x = 0, y = 0, goalX = 0, goalY = 0;
    let writtenX = 0, writtenY = 0;
    let mode = '';
    const effect = {
      read() {
        if (!input) return;
        rect ??= area.getBoundingClientRect();
        goalX = rect.width ? clamp(((input.clientX - rect.left) / rect.width) * 2 - 1) : 0;
        goalY = rect.height ? clamp(((input.clientY - rect.top) / rect.height) * 2 - 1) : 0;
      },
      write() {
        x += (goalX - x) * 0.3;
        y += (goalY - y) * 0.3;
        const moving = Math.abs(goalX - x) >= MIN_CHANGE || Math.abs(goalY - y) >= MIN_CHANGE;
        if (!moving) { x = goalX; y = goalY; }
        if (Math.abs(x - writtenX) >= MIN_CHANGE || Math.abs(y - writtenY) >= MIN_CHANGE || (!moving && (x !== writtenX || y !== writtenY))) {
          el.style.setProperty('--lean-x', x.toFixed(3));
          el.style.setProperty('--lean-y', y.toFixed(3));
          writtenX = x;
          writtenY = y;
        }
        const nextMode = input ? 'mouse' : phone?.active ? 'phone' : '';
        if (mode !== nextMode) {
          el.classList.toggle('is-tilting', Boolean(nextMode));
          el.classList.toggle('tilt-phone', nextMode === 'phone');
          mode = nextMode;
        }
        return moving;
      },
    };

    const wake = () => {
      if (!inView || document.hidden) return;
      activeEffects.add(effect);
      if (!frame) frame = requestAnimationFrame(step);
    };
    const onTilt = (sample) => {
      phone = sample;
      if (input) return;
      goalX = sample.x;
      goalY = sample.y;
      wake();
    };
    const onMove = (e) => {
      if (e.pointerType === 'touch') return;
      input = e;
      wake();
    };
    const onLeave = () => {
      input = null;
      rect = null;
      goalX = phone?.x ?? 0;
      goalY = phone?.y ?? 0;
      wake();
    };
    const invalidateRect = () => { rect = null; };

    const pause = () => {
      unsubscribe?.();
      unsubscribe = undefined;
      activeEffects.delete(effect);
      if (!activeEffects.size && frame) { cancelAnimationFrame(frame); frame = 0; }
      phone = input = null;
      rect = null;
      x = y = goalX = goalY = writtenX = writtenY = 0;
      mode = '';
      el.style.removeProperty('--lean-x');
      el.style.removeProperty('--lean-y');
      el.classList.remove('is-tilting', 'tilt-phone');
    };
    const sync = () => {
      if (inView && !document.hidden) unsubscribe ??= subscribeToTilt(onTilt);
      else pause();
    };
    const observer = typeof IntersectionObserver === 'function' ? new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      sync();
    }) : null;
    observer?.observe(el);
    sync();
    area.addEventListener('pointermove', onMove);
    area.addEventListener('pointerleave', onLeave);
    document.addEventListener('visibilitychange', sync);
    window.addEventListener('resize', invalidateRect);
    window.addEventListener('scroll', invalidateRect, { capture: true, passive: true });

    return () => {
      observer?.disconnect();
      pause();
      area.removeEventListener('pointermove', onMove);
      area.removeEventListener('pointerleave', onLeave);
      document.removeEventListener('visibilitychange', sync);
      window.removeEventListener('resize', invalidateRect);
      window.removeEventListener('scroll', invalidateRect, true);
    };
  }, [el, track]);

  return setEl;
}
