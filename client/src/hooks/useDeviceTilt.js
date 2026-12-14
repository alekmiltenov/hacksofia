import { useEffect, useRef, useState } from 'react';

// One orientation listener and one calibrated sample for all tilt effects.
const tilt = { active: false, x: 0, y: 0 };
const listeners = new Set();
const statusListeners = new Set();
let status = 'idle';
let users = 0;
let origin = null;
let requesting = false;

const isTouchScreen = () => window.matchMedia('(pointer: coarse)').matches;
const needsPermission = () => typeof window.DeviceOrientationEvent?.requestPermission === 'function' && isTouchScreen();
const changed = (next, previous) => next === 0 ? previous !== 0 : Math.abs(next - previous) >= 0.015;

function axis(value, neutral) {
  const delta = ((value - neutral + 540) % 360) - 180;
  const magnitude = Math.abs(delta);
  return magnitude <= 2 ? 0 : Math.sign(delta) * Math.min(1, (magnitude - 2) / 28);
}

function publish(active, x, y) {
  if (tilt.active === active && !changed(x, tilt.x) && !changed(y, tilt.y)) return;
  tilt.active = active;
  tilt.x = x;
  tilt.y = y;
  for (const listener of listeners) listener(tilt);
}

function onOrientation({ beta, gamma }) {
  if (!Number.isFinite(beta) || !Number.isFinite(gamma)) return;
  const angle = window.screen.orientation?.angle ?? window.orientation ?? 0;
  if (origin?.angle !== angle) origin = { beta, gamma, angle };
  const x = axis(gamma, origin.gamma);
  const y = axis(beta, origin.beta);
  switch ((angle + 360) % 360) {
    case 90: publish(true, y, -x); break;
    case 180: publish(true, -x, -y); break;
    case 270: publish(true, -y, x); break;
    default: publish(true, x, y);
  }
}

function syncSensor() {
  window.removeEventListener('deviceorientation', onOrientation);
  if (users && status === 'listening' && !document.hidden) {
    window.addEventListener('deviceorientation', onOrientation);
  } else {
    origin = null;
    publish(false, 0, 0);
  }
}

function setStatus(next) {
  status = next;
  syncSensor();
  for (const listener of statusListeners) listener(next);
  window.removeEventListener('touchend', requestTilt);
  window.removeEventListener('click', requestTilt);
}

// Safari requires the permission prompt to be requested within a real tap.
async function requestTilt() {
  if (status !== 'idle' || requesting) return;
  if (!needsPermission()) {
    if (typeof window.DeviceOrientationEvent === 'function' && isTouchScreen()) setStatus('listening');
    return;
  }
  requesting = true;
  try {
    const answer = await window.DeviceOrientationEvent.requestPermission();
    setStatus(answer === 'granted' ? 'listening' : 'denied');
  } catch {
    // A scroll's touchend can be rejected. Leave the next tap free to retry.
  } finally {
    requesting = false;
  }
}

function retainSensor() {
  if (users++ === 0) {
    document.addEventListener('visibilitychange', syncSensor);
    if (status === 'idle' && needsPermission()) {
      window.addEventListener('touchend', requestTilt, { passive: true });
      window.addEventListener('click', requestTilt);
    } else {
      requestTilt();
      syncSensor();
    }
  }
  return () => {
    if (--users) return;
    document.removeEventListener('visibilitychange', syncSensor);
    window.removeEventListener('touchend', requestTilt);
    window.removeEventListener('click', requestTilt);
    syncSensor();
  };
}

export function subscribeToTilt(listener) {
  listeners.add(listener);
  const release = retainSensor();
  listener(tilt);
  return () => {
    listeners.delete(listener);
    release();
  };
}

export function useDeviceTilt(enabled) {
  const ref = useRef(tilt);
  useEffect(() => enabled ? retainSensor() : undefined, [enabled]);
  return ref;
}

export function useTiltPermission() {
  const [current, setCurrent] = useState(status);
  useEffect(() => {
    statusListeners.add(setCurrent);
    return () => statusListeners.delete(setCurrent);
  }, []);
  return { needed: needsPermission() && current === 'idle', request: requestTilt };
}
