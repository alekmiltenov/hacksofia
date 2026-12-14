import { useEffect, useRef, useState } from 'react';

// Phone tilt as numbers from -1 to 1, shared by everything that uses it (one sensor listener for the whole page).
//
//   useDeviceTilt()       → ref with { active, x, y }; read it inside animation loops (no re-renders)
//   useTiltPermission()   → { needed, request }; for an "enable tilt" button (iPhone only)
//
// Android: works straight away. iPhone: Safari only shows its permission prompt when requestPermission()
// runs inside a real tap, so we retry on every tap (not on scroll-ends) until it is granted or denied,
// and the hero also shows an explicit button. Sensors are blocked in some embeds (e.g. preview iframes)
// and on plain http — then `active` simply stays false and the hero auto-wanders instead.

const tilt = { active: false, x: 0, y: 0 };
let status = 'idle'; // idle | listening | denied
const statusListeners = new Set();

const clamp = (v) => Math.max(-1, Math.min(1, v));
const isTouchScreen = () => window.matchMedia('(pointer: coarse)').matches;
// Desktop Chrome also has requestPermission, but tilt only matters on phones/tablets.
const needsPermission = () => typeof window.DeviceOrientationEvent?.requestPermission === 'function' && isTouchScreen();

function onOrientation(e) {
  if (e.gamma == null || e.beta == null) return;
  tilt.active = true;
  tilt.x = clamp(e.gamma / 30); // left/right
  tilt.y = clamp((e.beta - 40) / 30); // forward/back, 40° ≈ normal holding angle
}

function setStatus(next) {
  status = next;
  statusListeners.forEach((listener) => listener(next));
}

function startListening() {
  if (status === 'listening' || !('DeviceOrientationEvent' in window)) return;
  window.addEventListener('deviceorientation', onOrientation);
  setStatus('listening');
}

/** Must be called from a tap/click handler on iPhone. */
async function requestTilt() {
  if (status !== 'idle') return;
  if (!needsPermission()) return startListening();
  try {
    const answer = await window.DeviceOrientationEvent.requestPermission();
    if (answer === 'granted') startListening();
    else setStatus('denied');
  } catch {
    // Not a real tap (iOS rejects those) — stay idle and try again on the next tap.
  }
}

let started = false;
function startOnce() {
  if (started) return;
  started = true;
  if (!needsPermission()) {
    startListening();
    return;
  }
  // iOS only lets requestPermission() run inside a tap. Safari sends no `click` for taps on plain areas,
  // so we also try on `touchend` (a scroll's touchend is rejected; we just try again on the next touch).
  const onTap = () => {
    if (status !== 'idle') {
      window.removeEventListener('touchend', onTap);
      window.removeEventListener('click', onTap);
      return;
    }
    requestTilt();
  };
  window.addEventListener('touchend', onTap, { passive: true });
  window.addEventListener('click', onTap);
}

export function useDeviceTilt() {
  const ref = useRef(tilt);
  useEffect(startOnce, []);
  return ref;
}

export function useTiltPermission() {
  const [current, setCurrent] = useState(status);
  useEffect(() => {
    startOnce();
    statusListeners.add(setCurrent);
    return () => statusListeners.delete(setCurrent);
  }, []);
  return { needed: needsPermission() && current === 'idle', request: requestTilt };
}
