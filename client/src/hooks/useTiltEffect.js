import { useEffect, useRef } from 'react';
import { prefersReducedMotion } from '../utils/seeded.js';
import { useDeviceTilt } from './useDeviceTilt.js';

// Makes an element react to the mouse (desktop) or phone tilt (mobile) through two CSS variables:
//   --lean-x, --lean-y   from -1 to 1
// CSS decides what moves and by how much, e.g. transform: rotateY(calc(var(--lean-x, 0) * 4deg)).
// Classes: `is-tilting` while active, `tilt-phone` when the phone's sensor drives it (so CSS can tone it down).
//
// Kept cheap on purpose: nothing runs while the element is off screen, values are smoothed (no sensor jitter),
// and the style is only touched when the value really changes. No React re-renders.
//
//   const ref = useTiltEffect();                      // follows the mouse over the element
//   const ref = useTiltEffect({ track: cardRef });    // follows the mouse over a bigger area

const PHONE_POLL_MS = 50;
const SMOOTHING = 0.3; // 0..1, lower = calmer
const MIN_CHANGE = 0.01;

export function useTiltEffect({ track } = {}) {
  const ref = useRef(null);
  const tilt = useDeviceTilt();

  useEffect(() => {
    const el = ref.current;
    const area = track?.current ?? el;
    if (!el || prefersReducedMotion()) return undefined;

    let shown = { x: 0, y: 0 };
    const write = (x, y) => {
      if (Math.abs(x - shown.x) < MIN_CHANGE && Math.abs(y - shown.y) < MIN_CHANGE) return;
      shown = { x, y };
      el.style.setProperty('--lean-x', x.toFixed(3));
      el.style.setProperty('--lean-y', y.toFixed(3));
    };

    // Mouse: one update per frame at most.
    let frame = 0;
    let pointer = null;
    const onMouseMove = (e) => {
      pointer = e;
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        const r = area.getBoundingClientRect();
        write(clamp(((pointer.clientX - r.left) / r.width) * 2 - 1), clamp(((pointer.clientY - r.top) / r.height) * 2 - 1));
      });
    };
    const onMouseEnter = () => el.classList.add('is-tilting');
    const onMouseLeave = () => {
      el.classList.remove('is-tilting');
      write(0, 0);
    };
    area.addEventListener('mousemove', onMouseMove);
    area.addEventListener('mouseenter', onMouseEnter);
    area.addEventListener('mouseleave', onMouseLeave);

    // Phone: poll the shared tilt only while the element is visible, smoothed.
    let poll = 0;
    let smooth = { x: 0, y: 0 };
    const startPolling = () => {
      if (poll) return;
      poll = setInterval(() => {
        if (!tilt.current.active) return;
        el.classList.add('is-tilting', 'tilt-phone');
        smooth = { x: smooth.x + (tilt.current.x - smooth.x) * SMOOTHING, y: smooth.y + (tilt.current.y - smooth.y) * SMOOTHING };
        write(smooth.x, smooth.y);
      }, PHONE_POLL_MS);
    };
    const stopPolling = () => {
      clearInterval(poll);
      poll = 0;
    };
    const observer = new IntersectionObserver(([entry]) => (entry.isIntersecting ? startPolling() : stopPolling()));
    observer.observe(el);

    return () => {
      observer.disconnect();
      stopPolling();
      cancelAnimationFrame(frame);
      area.removeEventListener('mousemove', onMouseMove);
      area.removeEventListener('mouseenter', onMouseEnter);
      area.removeEventListener('mouseleave', onMouseLeave);
    };
  }, [tilt, track]);

  return ref;
}

const clamp = (v) => Math.max(-1, Math.min(1, v));
