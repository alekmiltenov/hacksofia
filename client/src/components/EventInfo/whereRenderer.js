// Canvas renderer & timeline for the WHERE zoom animation (Earth → Bulgaria → Sofia → Capital Fort).

import { geoGraticule10, geoInterpolate, geoOrthographic, geoPath } from 'd3-geo';
import { EVENT } from '../../config.js';
import { BULGARIA, LAND, METRES, NEIGHBOURS, PLACES } from './mapData.js';
import { drawPhoto } from './fortPhoto.js';
import { drawSofiaHalftone, sofiaLayers } from './sofiaLayers.js';

const SOFIA_VIEW = [23.345, 42.68];
const START = { c: [-8, 28], s: 0.42 };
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
const PINS = [
  { t: 1.4, hide: 1.9 + 0.9 * 1.6, at: PLACES.bulgaria, label: 'BULGARIA' },
  { t: 3.5, hide: 4.0 + 0.9 * 1.6, at: PLACES.sofia, label: 'SOFIA' },
  { t: 5.6, hide: 12.3, at: PLACES.fort, label: 'CAPITAL FORT' },
];
const PHOTO_START = 8.1;
const PHOTO_LENGTH = 1.3;
const PHOTO_OUT = 11.9;
const PHOTO_OUT_LENGTH = 0.5;
export const LOOP_END = 14.5;
export const STILL_TIME = 10;
export const CAPTIONS = [
  { t: 0, text: 'EARTH' },
  { t: 1.4, text: 'BULGARIA' },
  { t: 3.5, text: 'SOFIA' },
  { t: 5.6, text: EVENT.venue.name.toUpperCase() },
  { t: PHOTO_START, text: EVENT.venue.address.toUpperCase() },
  { t: PHOTO_OUT, text: EVENT.venue.name.toUpperCase() },
  { t: 13.2, text: 'EARTH' },
];

const EARTH_RADIUS_M = 6378137;
const RAD_TO_DEG = 180 / Math.PI;
const GRATICULE = geoGraticule10();
const SPHERE = { type: 'Sphere' };
const BULGARIA_GEO = BULGARIA.map((coordinates) => ({ type: 'Polygon', coordinates }));

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const ease = (x) => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2);
const ramp = (v, from, to) => clamp((v - from) / (to - from));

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

function bboxOf(rings) {
  let minLon = Infinity, maxLon = -Infinity, minLat = Infinity, maxLat = -Infinity;
  for (const pts of rings) {
    for (const [lon, lat] of pts) {
      if (lon < minLon) minLon = lon;
      if (lon > maxLon) maxLon = lon;
      if (lat < minLat) minLat = lat;
      if (lat > maxLat) maxLat = lat;
    }
  }
  return [minLon, minLat, maxLon, maxLat];
}

const LAND_SHAPES = LAND.map((coordinates) => ({ geo: { type: 'Polygon', coordinates }, box: bboxOf(coordinates) }));
const NEIGHBOUR_SHAPES = NEIGHBOURS.map((coordinates) => ({ geo: { type: 'LineString', coordinates }, box: bboxOf([coordinates]) }));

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

function viewAt(time) {
  const { a, b, f, s } = segmentAt(time);
  const g = a.s === b.s ? f : (1 / a.s - 1 / s) / (1 / a.s - 1 / b.s);
  const c = (a.c[0] === b.c[0] && a.c[1] === b.c[1]) ? a.c : geoInterpolate(a.c, b.c)(g);
  return { c, s, target: b.s < a.s ? a.c : b.c };
}

function zoomSpeed(time) {
  const dt = 1 / 60;
  return Math.abs(Math.log(segmentAt(time + dt).s) - Math.log(segmentAt(Math.max(0, time - dt)).s)) / (2 * dt);
}

export function captionAt(time) {
  for (let i = CAPTIONS.length - 1; i >= 0; i--) if (time >= CAPTIONS[i].t) return CAPTIONS[i].text;
  return CAPTIONS[0].text;
}

export function dotPattern(ctx, colour, dpr, step = 6, radius = 1.35) {
  const tile = document.createElement('canvas');
  tile.width = tile.height = Math.round(step * dpr);
  const g = tile.getContext('2d');
  g.fillStyle = colour;
  for (const [x, y] of [[0.25, 0.25], [0.75, 0.75]]) {
    g.beginPath();
    g.arc(x * tile.width, y * tile.height, radius * dpr, 0, Math.PI * 2);
    g.fill();
  }
  const pattern = ctx.createPattern(tile, 'repeat');
  pattern.setTransform(new DOMMatrix().scale(1 / dpr));
  return pattern;
}

function makeProjection(view, w, h) {
  return geoOrthographic()
    .rotate([-view.c[0], -view.c[1]])
    .scale(view.s * w)
    .translate([w / 2, h / 2])
    .clipAngle(90)
    .clipExtent([[-20, -20], [w + 20, h + 20]])
    .precision(view.s > 2 ? 1.2 : 0.6);
}

function drawPin(ctx, x, y, drop, colours, label, opacity = 1) {
  const fall = drop < 0.7 ? (1 - drop / 0.7) ** 2 : Math.sin(((drop - 0.7) / 0.3) * Math.PI) * 0.06;
  const py = y - 46 * fall;
  if (drop > 0.68) {
    const t = clamp((drop - 0.68) / 0.32);
    const r = 4 + 26 * t;
    ctx.globalAlpha = (1 - t) * opacity;
    ctx.strokeStyle = colours.paper;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(x, y, r, r * 0.45, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.globalAlpha = clamp(drop * 3) * opacity;
  ctx.beginPath();
  ctx.moveTo(x, py);
  ctx.bezierCurveTo(x - 4, py - 9, x - 11, py - 15, x - 11, py - 22);
  ctx.arc(x, py - 22, 11, Math.PI, 0);
  ctx.bezierCurveTo(x + 11, py - 15, x + 4, py - 9, x, py);
  ctx.fillStyle = colours.paper;
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = colours.accent;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x, py - 22, 4, 0, Math.PI * 2);
  ctx.fillStyle = colours.accent;
  ctx.fill();
  if (label && drop > 0.75) {
    ctx.globalAlpha = clamp((drop - 0.75) / 0.25);
    ctx.font = '700 12px "Space Mono", monospace';
    const w = ctx.measureText(label).width + 14;
    ctx.fillStyle = colours.paper;
    ctx.fillRect(x + 16, py - 34, w, 22);
    ctx.strokeStyle = colours.accent;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x + 16.75, py - 33.25, w - 1.5, 20.5);
    ctx.fillStyle = colours.accent;
    ctx.fillText(label, x + 23, py - 19);
  }
  ctx.globalAlpha = 1;
}

function drawMap(ctx, w, h, dpr, view, colours, patterns) {
  const k = view.s;
  const proj = makeProjection(view, w, h);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.globalAlpha = 1;

  if (k < 90) {
    const path = geoPath(proj, ctx);
    const cull = k >= 1.8;
    const halfLat = cull ? ((h / (2 * k * w)) * RAD_TO_DEG) * 1.45 + 2 : 180;
    const halfLon = cull ? ((0.5 / k) * RAD_TO_DEG / Math.max(0.25, Math.cos((view.c[1] * Math.PI) / 180))) * 1.45 + 3 : 360;
    const visible = (b) => !cull || (b[2] >= view.c[0] - halfLon && b[0] <= view.c[0] + halfLon && b[3] >= view.c[1] - halfLat && b[1] <= view.c[1] + halfLat);

    ctx.fillStyle = colours.paper;
    ctx.fillRect(0, 0, w, h);

    const globe = 1 - ramp(k, 1, 4);
    if (globe > 0) {
      ctx.globalAlpha = globe;
      ctx.beginPath(); path(SPHERE);
      ctx.strokeStyle = colours.ink; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.globalAlpha = globe * 0.18;
      ctx.beginPath(); path(GRATICULE);
      ctx.lineWidth = 0.75; ctx.stroke();
    }

    const landAlpha = 1 - ramp(k, 30, 90);
    if (landAlpha > 0) {
      ctx.globalAlpha = landAlpha;
      ctx.beginPath();
      for (const s of LAND_SHAPES) if (visible(s.box)) path(s.geo);
      ctx.fillStyle = patterns.ink;
      ctx.fill('evenodd');
    }

    const nbAlpha = ramp(k, 2.5, 5) * (1 - ramp(k, 40, 120)) * 0.7;
    if (nbAlpha > 0) {
      ctx.globalAlpha = nbAlpha;
      ctx.beginPath();
      for (const s of NEIGHBOUR_SHAPES) if (visible(s.box)) path(s.geo);
      ctx.strokeStyle = colours.ink; ctx.lineWidth = 1; ctx.lineJoin = ctx.lineCap = 'round'; ctx.stroke();
    }

    ctx.globalAlpha = 1;
    ctx.beginPath();
    for (const geo of BULGARIA_GEO) path(geo);
    ctx.fillStyle = colours.accent;
    ctx.fill('evenodd');
  } else {
    ctx.fillStyle = colours.accent;
    ctx.fillRect(0, 0, w, h);
  }

  if (k < 4.5) return;

  const layers = sofiaLayers();
  const [ox, oy] = proj(METRES.origin) ?? [w / 2, h / 2];
  const m = (k * w) / EARTH_RADIUS_M;
  const toMetresSpace = () => ctx.setTransform(dpr * m, 0, 0, dpr * m, dpr * ox, dpr * oy);
  toMetresSpace();

  // Sofia: one halftone through a fixed dot screen; the 40 m data blends in as a change of tone
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  drawSofiaHalftone(ctx, {
    w, h, ox, oy, m,
    nearWeight: ramp(k, 250, 1100),
    alpha: ramp(k, 5, 14) * (1 - ramp(k, 2600, 3900)),
    colour: colours.paper,
  });
  toMetresSpace();
  const roads = ramp(k, 28, 90) * (1 - ramp(k, 2600, 3900));
  if (roads > 0) {
    const [cx, cy] = layers.cityCentre;
    const g = ctx.createRadialGradient(cx, cy, 6000, cx, cy, 15500);
    g.addColorStop(0, colours.paper);
    g.addColorStop(1, `${colours.paper}00`);
    ctx.globalAlpha = roads;
    ctx.strokeStyle = g;
    ctx.lineJoin = ctx.lineCap = 'round';
    for (const [shape, px] of layers.roads) {
      ctx.lineWidth = (px * Math.min(1.6, Math.max(1, k / 400))) / m;
      ctx.stroke(shape);
    }
  }
  const street = ramp(k, 2600, 3900);
  if (street > 0) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalAlpha = street;
    ctx.fillStyle = colours.accent;
    ctx.fillRect(0, 0, w, h);
    toMetresSpace();
    patterns.paper.setTransform(ctx.getTransform().invertSelf());
    ctx.fillStyle = patterns.paper;
    ctx.fill(layers.buildings, 'evenodd');
    ctx.strokeStyle = colours.paper;
    ctx.lineJoin = ctx.lineCap = 'round';
    for (const [shape, px] of layers.streets) {
      ctx.lineWidth = px / m;
      ctx.stroke(shape);
    }
    ctx.fillStyle = colours.paper;
    ctx.fill(layers.fort);
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.globalAlpha = 1;
}

export function photoHoldEnd(time) {
  return time >= PHOTO_START + PHOTO_LENGTH && time < PHOTO_OUT ? PHOTO_OUT : 0;
}

export function drawFrame(ctx, s, w, h, dpr, time, colours) {
  const photo = time < PHOTO_OUT ? clamp((time - PHOTO_START) / PHOTO_LENGTH) : 1 - clamp((time - PHOTO_OUT) / PHOTO_OUT_LENGTH);
  if (photoHoldEnd(time)) {
    drawPhoto(ctx, w, h, dpr, 1, colours, s.photoCache);
    return;
  }

  const view = viewAt(time);
  const mapKey = `${view.c[0].toFixed(5)},${view.c[1].toFixed(5)},${view.s.toFixed(4)},${s.coloursKey},${w}x${h}`;
  if (s.lastMapKey !== mapKey) {
    drawMap(s.buffer.getContext('2d'), w, h, dpr, view, colours, s.patterns);
    s.lastMapKey = mapKey;
  }

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.drawImage(s.buffer, 0, 0);

  const amount = Math.min(0.07, zoomSpeed(time) * 0.011);
  if (amount > 0.004) {
    const focus = makeProjection(view, w, h)(view.target) ?? [w / 2, h / 2];
    const fx = clamp(focus[0], 0, w) * dpr;
    const fy = clamp(focus[1], 0, h) * dpr;
    const passes = w < 520 ? 2 : 3;
    for (let i = 1; i <= passes; i++) {
      const z = 1 + (amount * i) / passes;
      ctx.globalAlpha = 0.34 / i;
      ctx.setTransform(z, 0, 0, z, fx * (1 - z), fy * (1 - z));
      ctx.drawImage(s.buffer, 0, 0);
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
  }

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  let proj = null;
  for (const pin of PINS) {
    if (time < pin.t || time > pin.hide + 0.18) continue;
    proj ??= makeProjection(view, w, h);
    const p = proj(pin.at);
    if (!p || p[0] < -30 || p[0] > w + 30 || p[1] < -30 || p[1] > h + 60) continue;
    const leaving = clamp((time - pin.hide) / 0.18);
    if (leaving > 0) {
      ctx.save();
      ctx.translate(p[0], p[1]);
      ctx.scale(1 - leaving * 0.6, 1 - leaving * 0.6);
      ctx.translate(-p[0], -p[1]);
      ctx.globalAlpha = 1 - leaving;
    }
    drawPin(ctx, p[0], p[1], clamp((time - pin.t) / 0.6), colours, leaving > 0 ? null : pin.label, 1 - leaving);
    if (leaving > 0) ctx.restore();
  }
  if (photo > 0) drawPhoto(ctx, w, h, dpr, photo, colours, s.photoCache);
  ctx.globalAlpha = 1;
}
