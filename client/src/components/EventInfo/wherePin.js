import { clamp } from './clamp.js';

// `drop` runs 0 to 1: the pin falls in, lands with a ripple, then shows its label.
export function drawPin(ctx, x, y, drop, colours, label, opacity = 1) {
  const fall = drop < 0.7 ? (1 - drop / 0.7) ** 2 : Math.sin(((drop - 0.7) / 0.3) * Math.PI) * 0.06;
  const py = y - 46 * fall;
  if (drop > 0.68) drawRipple(ctx, x, y, drop, colours, opacity);
  ctx.globalAlpha = clamp(drop * 3) * opacity;
  drawPinBody(ctx, x, py, colours);
  if (label && drop > 0.75) drawPinLabel(ctx, x, py, drop, colours, label);
  ctx.globalAlpha = 1;
}

function drawRipple(ctx, x, y, drop, colours, opacity) {
  const t = clamp((drop - 0.68) / 0.32);
  const r = 4 + 26 * t;
  ctx.globalAlpha = (1 - t) * opacity;
  ctx.strokeStyle = colours.paper;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(x, y, r, r * 0.45, 0, 0, Math.PI * 2);
  ctx.stroke();
}

function drawPinBody(ctx, x, py, colours) {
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
}

function drawPinLabel(ctx, x, py, drop, colours, label) {
  ctx.globalAlpha = clamp((drop - 0.75) / 0.25);
  ctx.font = `700 12px ${colours.labelFont}`;
  const w = ctx.measureText(label).width + 14;
  ctx.fillStyle = colours.paper;
  ctx.fillRect(x + 16, py - 34, w, 22);
  ctx.strokeStyle = colours.accent;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(x + 16.75, py - 33.25, w - 1.5, 20.5);
  ctx.fillStyle = colours.accent;
  ctx.fillText(label, x + 23, py - 19);
}
