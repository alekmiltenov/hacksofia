// Camera path, captions and timing of the WHERE zoom animation (Earth → Bulgaria → Sofia → Capital Fort).

import { geoInterpolate } from 'd3-geo';
import { PLACES } from './mapData.js';
import { clamp } from './clamp.js';

const SOFIA_VIEW = [23.345, 42.68];
const START = { c: [-8, 28], s: 0.42 };
// Camera keyframes: centre `c` (lon, lat) and zoom `s` at time `t` (seconds).
const VIEWS = [
  { t: 0, ...START },
  { t: 1.4, c: PLACES.bulgaria, s: 0.42 },
  { t: 1.9, c: PLACES.bulgaria, s: 0.42 },
  { t: 3.5, c: PLACES.bulgaria, s: 7.5 },
  { t: 4.0, c: PLACES.bulgaria, s: 7.5 },
  { t: 5.6, c: SOFIA_VIEW, s: 230 },
  { t: 6.1, c: SOFIA_VIEW, s: 230 },
  { t: 8.0, c: PLACES.fort, s: 5000 },
  { t: 12.4, c: PLACES.fort, s: 5000 },
  { t: 14.2, ...START },
];
// A pin drops in over PIN_DROP_LENGTH and shrinks away over PIN_OUT_LENGTH after `hide`.
// The first two leave 90% of the way through the 1.6 s zoom that follows them.
export const PIN_DROP_LENGTH = 0.6;
export const PIN_OUT_LENGTH = 0.18;
export const PINS = [
  { t: 1.4, hide: 1.9 + 0.9 * 1.6, at: PLACES.bulgaria, label: 'bulgaria' },
  { t: 3.5, hide: 4.0 + 0.9 * 1.6, at: PLACES.sofia, label: 'sofia' },
  { t: 5.6, hide: 12.3, at: PLACES.fort, label: 'venue' },
];
const PHOTO_START = 8.1;
const PHOTO_LENGTH = 1.3;
const PHOTO_OUT = 11.9;
const PHOTO_OUT_LENGTH = 0.5;
export const LOOP_END = 14.5;
export const STILL_TIME = 10;
// Captions and pin labels are keys: WhereMap words them in the active language.
export const CAPTIONS = [
  { t: 0, key: 'earth' },
  { t: 1.4, key: 'bulgaria' },
  { t: 3.5, key: 'sofia' },
  { t: 5.6, key: 'venue' },
  { t: PHOTO_START, key: 'address' },
  { t: PHOTO_OUT, key: 'venue' },
  { t: 13.2, key: 'earth' },
];

const ease = (x) => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2);

function bezier(x1, y1, x2, y2) {
  const at = (a, b, t) => 3 * a * t * (1 - t) ** 2 + 3 * b * t * t * (1 - t) + t ** 3;
  return (x) => {
    let lo = 0;
    let hi = 1;
    for (let i = 0; i < 18; i++) { const mid = (lo + hi) / 2; if (at(x1, x2, mid) < x) lo = mid; else hi = mid; }
    return at(y1, y2, (lo + hi) / 2);
  };
}
const zoomEase = bezier(0.38, 0, 0.12, 1);

function segmentAt(time) {
  let i = 0;
  while (i < VIEWS.length - 2 && time >= VIEWS[i + 1].t) i++;
  const a = VIEWS[i];
  const b = VIEWS[i + 1];
  const x = clamp((time - a.t) / (b.t - a.t));
  const f = a.s === b.s ? ease(x) : zoomEase(x);
  const s = a.s === b.s ? a.s : Math.exp(Math.log(a.s) + (Math.log(b.s) - Math.log(a.s)) * f);
  return { a, b, f, s };
}

// Where the camera is at `time`; `target` is the point the zoom runs toward (or away from).
export function viewAt(time) {
  const { a, b, f, s } = segmentAt(time);
  const g = a.s === b.s ? f : (1 / a.s - 1 / s) / (1 / a.s - 1 / b.s);
  const c = (a.c[0] === b.c[0] && a.c[1] === b.c[1]) ? a.c : geoInterpolate(a.c, b.c)(g);
  return { c, s, target: b.s < a.s ? a.c : b.c };
}

// How fast the zoom is changing (log zoom per second); drives the zoom blur.
export function zoomSpeed(time) {
  const dt = 1 / 60;
  return Math.abs(Math.log(segmentAt(time + dt).s) - Math.log(segmentAt(Math.max(0, time - dt)).s)) / (2 * dt);
}

export function captionAt(time) {
  for (let i = CAPTIONS.length - 1; i >= 0; i--) if (time >= CAPTIONS[i].t) return CAPTIONS[i].key;
  return CAPTIONS[0].key;
}

// How far the photo of the venue has faded in (0 to 1).
export function photoAmount(time) {
  return time < PHOTO_OUT ? clamp((time - PHOTO_START) / PHOTO_LENGTH) : 1 - clamp((time - PHOTO_OUT) / PHOTO_OUT_LENGTH);
}

// While the photo is fully shown nothing moves, so the loop sleeps until this time. 0 when not holding.
export function photoHoldEnd(time) {
  return time >= PHOTO_START + PHOTO_LENGTH && time < PHOTO_OUT ? PHOTO_OUT : 0;
}
