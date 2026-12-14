import { LOGOS } from '../Logo/logoData.js';
// Draws the hero's text (thickened and blurred) into an offscreen canvas.
// The result says, for every pixel of the hero, how much the dots should shrink there,
// so the halftone leaves a clean letter-shaped gap around the title instead of a box.

const BLUR_PX = 3;

/** Returns the mask pixels in RGBA order. */
export function buildTitleMask(heroEl, titleEl, taglineEl, width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const g = canvas.getContext('2d', { willReadFrequently: true });
  if (!g || typeof Path2D !== 'function') return null;
  g.fillStyle = g.strokeStyle = '#000';
  g.lineJoin = 'round';
  g.filter = `blur(${BLUR_PX}px)`;

  const heroRect = heroEl.getBoundingClientRect();
  const titleSize = parseFloat(getComputedStyle(titleEl).fontSize);
  const logo = titleEl?.querySelector('svg[data-logo]');
  if (logo) drawLogo(g, heroRect, logo, Math.max(12, titleSize * 0.15));
  drawText(g, heroRect, taglineEl, 12);

  return g.getImageData(0, 0, width, height).data;
}

function drawText(g, heroRect, el, outlinePx) {
  if (!el) return;
  const rect = el.getBoundingClientRect();
  const style = getComputedStyle(el);
  const size = parseFloat(style.fontSize);
  g.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
  if ('letterSpacing' in g) g.letterSpacing = style.letterSpacing;

  const lines = el.innerText.split('\n').filter((line) => line.trim());
  if (!lines.length) return;
  const lineHeight = rect.height / lines.length;
  // Canvas text can measure a little differently from the page: stretch each line to the width on screen
  const stretch = rect.width / Math.max(...lines.map((line) => g.measureText(line).width));
  const x = rect.left - heroRect.left;
  lines.forEach((line, i) => {
    const m = g.measureText(line);
    const ascent = m.fontBoundingBoxAscent ?? m.actualBoundingBoxAscent;
    const descent = m.fontBoundingBoxDescent ?? m.actualBoundingBoxDescent;
    const baseline = rect.top - heroRect.top + i * lineHeight + (lineHeight - ascent - descent) / 2 + ascent;
    g.save();
    g.translate(x, baseline);
    g.scale(stretch, 1);
    g.lineWidth = outlinePx;
    g.strokeText(line, 0, 0);
    g.fillText(line, 0, 0);
    // no dots in the spaces either: around the tagline's "·" they read as punctuation
    g.fillRect(0, -size, g.measureText(line).width, size * 1.25);
    g.restore();
  });
}

/** The title is the logo (inline SVG): the gap follows the full letter outlines, so its dots sit on a clean background. */
function drawLogo(g, heroRect, svg, outlinePx) {
  const logo = LOGOS[svg.dataset.logo];
  if (!logo) return;
  const rect = svg.getBoundingClientRect();
  const [vx, vy, vw] = logo.viewBox.split(' ').map(Number);
  const s = rect.width / vw;
  g.save();
  g.translate(rect.left - heroRect.left - vx * s, rect.top - heroRect.top - vy * s);
  g.scale(s, s);
  g.lineWidth = outlinePx / s;
  const path = new Path2D(logo.d);
  g.stroke(path);
  g.fill(path);
  g.restore();
}
