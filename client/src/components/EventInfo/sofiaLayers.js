import { BUILDING_RINGS, CITY_DOTS, CITY_ROADS, FORT, METRES, NEAR_DOTS, STREET_LINES } from './mapData.js';

// Turns the packed Sofia data in mapData.js into cached shapes (roads, streets, buildings) in metres
// from Capital Fort (x east, y south), and prints the building-density grids as one halftone (below).

const BASE36 = '0123456789abcdefghijklmnopqrstuvwxyz';

/** "dx,dy,dx,dy|…" → [[[x, y], …], …] */
function lines(packed) {
  if (!packed) return [];
  return packed.split('|').map((line) => {
    const n = line.split(',').map(Number);
    const pts = [];
    let x = 0;
    let y = 0;
    for (let i = 0; i < n.length; i += 2) {
      x += n[i];
      y += n[i + 1];
      pts.push([x, y]);
    }
    return pts;
  });
}

/** "class:lines#class:lines" → { class: [[x, y], …][] } */
function byClass(packed) {
  return Object.fromEntries(packed.split('#').map((part) => {
    const at = part.indexOf(':');
    return [part.slice(0, at), lines(part.slice(at + 1))];
  }));
}

function linePath(list, closed = false) {
  const path = new Path2D();
  for (const pts of list) {
    pts.forEach(([x, y], i) => (i ? path.lineTo(x, y) : path.moveTo(x, y)));
    if (closed) path.closePath();
  }
  return path;
}

const toMetres = ([lon, lat]) => [(lon - METRES.origin[0]) * METRES.kx, (METRES.origin[1] - lat) * METRES.ky];

let built = null;

export function sofiaLayers() {
  if (built) return built;
  const roads = byClass(CITY_ROADS);
  const streets = byClass(STREET_LINES);
  built = {
    roads: [
      [linePath(roads.secondary ?? []), 1.1],
      [linePath(roads.primary ?? []), 1.9],
      [linePath([...(roads.trunk ?? []), ...(roads.motorway ?? [])]), 3],
    ],
    streets: [
      [linePath(streets.service ?? []), 1],
      [linePath(streets.minor ?? []), 1.6],
      [linePath(streets.tertiary ?? []), 2.6],
      [linePath(streets.secondary ?? []), 3.6],
      [linePath(streets.primary ?? []), 5],
      [linePath(streets.trunk ?? []), 7],
    ],
    buildings: linePath(lines(BUILDING_RINGS), true),
    fort: linePath([FORT.map(toMetres)], true),
    cityCentre: toMetres([23.33, 42.685]),
  };
  return built;
}

// ---------------------------------------------------------------------------------------------
// Sofia as one continuous halftone.
// The two density grids (whole city at 200 m, the area round the venue at 40 m) are treated as
// images and printed through a fixed on-screen dot screen. Zooming in only magnifies the image
// under the screen, so dots never balloon into blobs, and the finer 40 m data blends in as a
// change of tone instead of a second layer of dots fading over the first.

const DOT_STEP = 6.5;   // CSS px between dots (like the land pattern)
const CITY_FULL = 0.25; // coverage each grid's top level stands for (see build_map2.mjs)
const NEAR_FULL = 0.45;
const TONE_FULL = 0.42; // coverage that prints as a full dot
const NEAR_EDGE = 25;   // cells over which the 40 m grid fades into the city grid

function densityGrid({ cols, rows, cell, x0, y0, data }, full) {
  const cells = data.replace(/_([0-9a-z]+)\./g, (_, n) => '0'.repeat(parseInt(n, 36)));
  const v = new Float32Array(cols * rows);
  for (let i = 0; i < v.length; i++) v[i] = (BASE36.indexOf(cells[i]) / 35) * full;
  return { cols, rows, cell, x0, y0, v };
}

/** Mip levels (2× box filter each) so far-out views average the data instead of aliasing it. */
function pyramid(base) {
  const levels = [base];
  let g = base;
  while (g.cols > 1 || g.rows > 1) {
    const cols = Math.ceil(g.cols / 2);
    const rows = Math.ceil(g.rows / 2);
    const v = new Float32Array(cols * rows);
    for (let r = 0; r < rows; r++) {
      for (let q = 0; q < cols; q++) {
        let s = 0;
        for (let dr = 0; dr < 2; dr++) for (let dq = 0; dq < 2; dq++) {
          const rr = 2 * r + dr;
          const qq = 2 * q + dq;
          if (rr < g.rows && qq < g.cols) s += g.v[rr * g.cols + qq];
        }
        v[r * cols + q] = s / 4;
      }
    }
    g = { cols, rows, cell: g.cell * 2, x0: g.x0, y0: g.y0, v };
    levels.push(g);
  }
  return levels;
}

function bilinear(g, xm, ym) {
  const fx = (xm - g.x0) / g.cell - 0.5;
  const fy = (ym - g.y0) / g.cell - 0.5;
  const q = Math.floor(fx);
  const r = Math.floor(fy);
  const tx = fx - q;
  const ty = fy - r;
  const at = (qq, rr) => (qq < 0 || rr < 0 || qq >= g.cols || rr >= g.rows ? 0 : g.v[rr * g.cols + qq]);
  return (at(q, r) * (1 - tx) + at(q + 1, r) * tx) * (1 - ty) + (at(q, r + 1) * (1 - tx) + at(q + 1, r + 1) * tx) * ty;
}

/** Trilinear sample: the mip level whose cells are about one screen dot across. */
function sampleLevels(levels, xm, ym, level) {
  const l0 = Math.min(levels.length - 1, Math.floor(level));
  const l1 = Math.min(levels.length - 1, l0 + 1);
  const t = level - Math.floor(level);
  const a = bilinear(levels[l0], xm, ym);
  return t > 0.01 && l1 !== l0 ? a + (bilinear(levels[l1], xm, ym) - a) * t : a;
}

let density = null;
function sofiaDensity() {
  if (density) return density;
  const city = densityGrid(CITY_DOTS, CITY_FULL);
  const near = densityGrid(NEAR_DOTS, NEAR_FULL);
  density = { city: pyramid(city), near: pyramid(near), centre: sofiaLayers().cityCentre };
  return density;
}

const smooth = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));

/**
 * Prints Sofia's building density as dots in screen space.
 * ctx must be in CSS px (dpr transform). (ox, oy) = screen position of the venue, m = px per metre,
 * nearWeight = how far the 40 m data has taken over (0 … 1), alpha = overall visibility.
 */
export function drawSofiaHalftone(ctx, { w, h, ox, oy, m, nearWeight, alpha, colour }) {
  if (alpha <= 0) return;
  const { city, near, centre } = sofiaDensity();
  const c0 = city[0];
  const n0 = near[0];
  const cityLevel = Math.max(0, Math.log2(DOT_STEP / (c0.cell * m)));
  const nearLevel = Math.max(0, Math.log2(DOT_STEP / (n0.cell * m)));
  // only visit the screen area the city covers
  const sx0 = Math.max(0, ox + c0.x0 * m);
  const sx1 = Math.min(w, ox + (c0.x0 + c0.cols * c0.cell) * m);
  const sy0 = Math.max(0, oy + c0.y0 * m);
  const sy1 = Math.min(h, oy + (c0.y0 + c0.rows * c0.cell) * m);
  if (sx1 <= sx0 || sy1 <= sy0) return;
  const rowH = DOT_STEP * 0.866;
  const rMax = DOT_STEP * 0.47; // full dots stop just short of touching, so it always reads as dots
  const nx0 = n0.x0;
  const ny0 = n0.y0;
  const nx1 = n0.x0 + n0.cols * n0.cell;
  const ny1 = n0.y0 + n0.rows * n0.cell;
  ctx.globalAlpha = alpha;
  ctx.fillStyle = colour;
  ctx.beginPath();
  for (let row = Math.floor(sy0 / rowH); row * rowH <= sy1 + rowH; row++) {
    const py = row * rowH;
    const shift = row % 2 ? DOT_STEP / 2 : 0;
    const ym = (py - oy) / m;
    for (let px = Math.floor((sx0 - shift) / DOT_STEP) * DOT_STEP + shift; px <= sx1 + DOT_STEP; px += DOT_STEP) {
      const xm = (px - ox) / m;
      // the whole city, softly vignetted towards its edge
      const d = Math.hypot(xm - centre[0], ym - centre[1]);
      let cov = sampleLevels(city, xm, ym, cityLevel) * (1 - smooth((d - 6000) / 9500));
      // the 40 m data takes over close to the venue, fading in from its own edges
      if (nearWeight > 0 && xm > nx0 && xm < nx1 && ym > ny0 && ym < ny1) {
        const q = (xm - nx0) / n0.cell;
        const r = (ym - ny0) / n0.cell;
        const edge = smooth(Math.min(q, r, n0.cols - q, n0.rows - r) / NEAR_EDGE);
        const wN = nearWeight * edge;
        cov = cov * (1 - wN) + sampleLevels(near, xm, ym, nearLevel) * wN;
      }
      const tone = Math.min(1, cov / TONE_FULL);
      if (tone < 0.03) continue;
      const rad = rMax * Math.sqrt(tone);
      ctx.moveTo(px + rad, py);
      ctx.arc(px, py, rad, 0, Math.PI * 2);
    }
  }
  ctx.fill();
}
