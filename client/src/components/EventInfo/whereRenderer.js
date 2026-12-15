// Draws one frame of the WHERE zoom animation: the cached map, the zoom blur, the pins and the venue photo.

import { drawPhoto } from './fortPhoto.js';
import { clamp } from './clamp.js';
import { drawPin } from './wherePin.js';
import { drawMap, makeProjection } from './whereMapDraw.js';
import { PINS, photoAmount, photoHoldEnd, viewAt, zoomSpeed } from './whereTimeline.js';

export function drawFrame(ctx, s, w, h, dpr, time, colours) {
  if (photoHoldEnd(time)) {
    drawPhoto(ctx, w, h, dpr, 1, colours, s.photoCache);
    return;
  }

  const view = viewAt(time);
  // The map is drawn into a buffer and only redrawn when the camera, colours or size change.
  const mapKey = `${view.c[0].toFixed(5)},${view.c[1].toFixed(5)},${view.s.toFixed(4)},${s.coloursKey},${w}x${h}`;
  if (s.lastMapKey !== mapKey) {
    drawMap(s.buffer.getContext('2d'), w, h, dpr, view, colours, s.patterns);
    s.lastMapKey = mapKey;
  }

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.drawImage(s.buffer, 0, 0);

  drawZoomBlur(ctx, s.buffer, w, h, dpr, view, time);
  drawPins(ctx, s, w, h, dpr, view, time, colours);

  const photo = photoAmount(time);
  if (photo > 0) drawPhoto(ctx, w, h, dpr, photo, colours, s.photoCache);
  ctx.globalAlpha = 1;
}

// While zooming, a few faint enlarged copies of the map, centred on the zoom target, smear it outward.
function drawZoomBlur(ctx, buffer, w, h, dpr, view, time) {
  const amount = Math.min(0.07, zoomSpeed(time) * 0.011);
  if (amount <= 0.004) return;
  const focus = makeProjection(view, w, h)(view.target) ?? [w / 2, h / 2];
  const fx = clamp(focus[0], 0, w) * dpr;
  const fy = clamp(focus[1], 0, h) * dpr;
  const passes = w < 520 ? 2 : 3;
  for (let i = 1; i <= passes; i++) {
    const z = 1 + (amount * i) / passes;
    ctx.globalAlpha = 0.34 / i;
    ctx.setTransform(z, 0, 0, z, fx * (1 - z), fy * (1 - z));
    ctx.drawImage(buffer, 0, 0);
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
}

function drawPins(ctx, s, w, h, dpr, view, time, colours) {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  let proj = null;
  for (const pin of PINS) {
    if (time < pin.t || time > pin.hide + 0.18) continue;
    proj ??= makeProjection(view, w, h);
    const p = proj(pin.at);
    if (!p || p[0] < -30 || p[0] > w + 30 || p[1] < -30 || p[1] > h + 60) continue;
    // A pin shrinks and fades away over its last 0.18 s, without its label.
    const leaving = clamp((time - pin.hide) / 0.18);
    if (leaving > 0) {
      ctx.save();
      ctx.translate(p[0], p[1]);
      ctx.scale(1 - leaving * 0.6, 1 - leaving * 0.6);
      ctx.translate(-p[0], -p[1]);
      ctx.globalAlpha = 1 - leaving;
    }
    drawPin(ctx, p[0], p[1], clamp((time - pin.t) / 0.6), colours, leaving > 0 ? null : s.labels[pin.label], 1 - leaving);
    if (leaving > 0) ctx.restore();
  }
}
