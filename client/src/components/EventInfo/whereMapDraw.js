// Draws the map layer of the WHERE animation: the globe and land first, then Sofia's dots, roads and streets once zoomed in.

import { geoGraticule10, geoOrthographic, geoPath } from 'd3-geo';
import { BULGARIA, LAND, METRES, NEIGHBOURS } from './mapData.js';
import { clamp } from './clamp.js';
import { drawSofiaHalftone, sofiaLayers } from './sofiaLayers.js';

const EARTH_RADIUS_M = 6378137;
const RAD_TO_DEG = 180 / Math.PI;
const GRATICULE = geoGraticule10();
const SPHERE = { type: 'Sphere' };
const BULGARIA_GEO = BULGARIA.map((coordinates) => ({ type: 'Polygon', coordinates }));

const ramp = (v, from, to) => clamp((v - from) / (to - from));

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

export function makeProjection(view, w, h) {
  return geoOrthographic()
    .rotate([-view.c[0], -view.c[1]])
    .scale(view.s * w)
    .translate([w / 2, h / 2])
    .clipAngle(90)
    .clipExtent([[-20, -20], [w + 20, h + 20]])
    .precision(view.s > 2 ? 1.2 : 0.6);
}

// A repeating dot screen: two dots per tile, so the land and buildings read as halftone.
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

export function drawMap(ctx, w, h, dpr, view, colours, patterns) {
  const k = view.s;
  const proj = makeProjection(view, w, h);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.globalAlpha = 1;

  // Past this zoom the whole screen is Sofia's accent colour; the land is no longer visible.
  if (k < 90) drawEarth(ctx, w, h, view, proj, colours, patterns);
  else {
    ctx.fillStyle = colours.accent;
    ctx.fillRect(0, 0, w, h);
  }

  if (k < 4.5) return;
  drawSofia(ctx, w, h, dpr, view, proj, colours, patterns);
}

function drawEarth(ctx, w, h, view, proj, colours, patterns) {
  const k = view.s;
  const path = geoPath(proj, ctx);
  const isVisible = makeIsVisible(view, w, h);

  ctx.fillStyle = colours.paper;
  ctx.fillRect(0, 0, w, h);
  drawGlobeOutline(ctx, path, k, colours);
  drawLand(ctx, path, k, isVisible, patterns);
  drawNeighbours(ctx, path, k, isVisible, colours);
  drawBulgaria(ctx, path, colours);
}

// When zoomed in, skips shapes whose bounding box is off screen. Boxes are [minLon, minLat, maxLon, maxLat].
function makeIsVisible(view, w, h) {
  const k = view.s;
  const cull = k >= 1.8;
  const halfLat = cull ? ((h / (2 * k * w)) * RAD_TO_DEG) * 1.45 + 2 : 180;
  const halfLon = cull ? ((0.5 / k) * RAD_TO_DEG / Math.max(0.25, Math.cos((view.c[1] * Math.PI) / 180))) * 1.45 + 3 : 360;
  return (box) => !cull || (box[2] >= view.c[0] - halfLon && box[0] <= view.c[0] + halfLon && box[3] >= view.c[1] - halfLat && box[1] <= view.c[1] + halfLat);
}

function drawGlobeOutline(ctx, path, k, colours) {
  const alpha = 1 - ramp(k, 1, 4);
  if (alpha <= 0) return;
  ctx.globalAlpha = alpha;
  ctx.beginPath(); path(SPHERE);
  ctx.strokeStyle = colours.ink; ctx.lineWidth = 1.5; ctx.stroke();
  ctx.globalAlpha = alpha * 0.18;
  ctx.beginPath(); path(GRATICULE);
  ctx.lineWidth = 0.75; ctx.stroke();
}

function drawLand(ctx, path, k, isVisible, patterns) {
  const alpha = 1 - ramp(k, 30, 90);
  if (alpha <= 0) return;
  ctx.globalAlpha = alpha;
  ctx.beginPath();
  for (const shape of LAND_SHAPES) if (isVisible(shape.box)) path(shape.geo);
  ctx.fillStyle = patterns.ink;
  ctx.fill('evenodd');
}

function drawNeighbours(ctx, path, k, isVisible, colours) {
  const alpha = ramp(k, 2.5, 5) * (1 - ramp(k, 40, 120)) * 0.7;
  if (alpha <= 0) return;
  ctx.globalAlpha = alpha;
  ctx.beginPath();
  for (const shape of NEIGHBOUR_SHAPES) if (isVisible(shape.box)) path(shape.geo);
  ctx.strokeStyle = colours.ink; ctx.lineWidth = 1; ctx.lineJoin = ctx.lineCap = 'round'; ctx.stroke();
}

function drawBulgaria(ctx, path, colours) {
  ctx.globalAlpha = 1;
  ctx.beginPath();
  for (const geo of BULGARIA_GEO) path(geo);
  ctx.fillStyle = colours.accent;
  ctx.fill('evenodd');
}

function drawSofia(ctx, w, h, dpr, view, proj, colours, patterns) {
  const k = view.s;
  const layers = sofiaLayers();
  const [ox, oy] = proj(METRES.origin) ?? [w / 2, h / 2];
  const m = (k * w) / EARTH_RADIUS_M;
  // Where the metres coordinates of the Sofia layers sit on the canvas, and how big a metre is.
  const metres = { dpr, ox, oy, m };

  // One halftone through a fixed dot screen; the 40 m data blends in as a change of tone
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  drawSofiaHalftone(ctx, {
    w, h, ox, oy, m,
    nearWeight: ramp(k, 250, 1100),
    alpha: ramp(k, 5, 14) * (1 - ramp(k, 2600, 3900)),
    colour: colours.paper,
  });
  drawRoads(ctx, layers, k, metres, colours);
  drawStreets(ctx, layers, k, w, h, metres, colours, patterns);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.globalAlpha = 1;
}

function useMetres(ctx, { dpr, ox, oy, m }) {
  ctx.setTransform(dpr * m, 0, 0, dpr * m, dpr * ox, dpr * oy);
}

// Main roads fade out toward the edge of the city.
function drawRoads(ctx, layers, k, metres, colours) {
  const alpha = ramp(k, 28, 90) * (1 - ramp(k, 2600, 3900));
  if (alpha <= 0) return;
  useMetres(ctx, metres);
  const [cx, cy] = layers.cityCentre;
  const fade = ctx.createRadialGradient(cx, cy, 6000, cx, cy, 15500);
  fade.addColorStop(0, colours.paper);
  fade.addColorStop(1, `${colours.paper}00`);
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = fade;
  ctx.lineJoin = ctx.lineCap = 'round';
  for (const [shape, px] of layers.roads) {
    ctx.lineWidth = (px * Math.min(1.6, Math.max(1, k / 400))) / metres.m;
    ctx.stroke(shape);
  }
}

// At street level the screen turns accent colour, with buildings as a dot screen and the fort solid.
function drawStreets(ctx, layers, k, w, h, metres, colours, patterns) {
  const alpha = ramp(k, 2600, 3900);
  if (alpha <= 0) return;
  ctx.setTransform(metres.dpr, 0, 0, metres.dpr, 0, 0);
  ctx.globalAlpha = alpha;
  ctx.fillStyle = colours.accent;
  ctx.fillRect(0, 0, w, h);
  useMetres(ctx, metres);
  patterns.paper.setTransform(ctx.getTransform().invertSelf());
  ctx.fillStyle = patterns.paper;
  ctx.fill(layers.buildings, 'evenodd');
  ctx.strokeStyle = colours.paper;
  ctx.lineJoin = ctx.lineCap = 'round';
  for (const [shape, px] of layers.streets) {
    ctx.lineWidth = px / metres.m;
    ctx.stroke(shape);
  }
  ctx.fillStyle = colours.paper;
  ctx.fill(layers.fort);
}
