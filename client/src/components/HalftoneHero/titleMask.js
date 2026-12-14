import { LOGOS } from '../Logo/logoData.js';
// Draws the hero's text (thickened and blurred) into an offscreen canvas.
// The result says, for every pixel of the hero, how much the dots should shrink there,
// so the halftone leaves a clean letter-shaped gap around the title instead of a box.

const TITLE_FONT = { family: 'Archivo', weight: '900', stretch: 'expanded', letterSpacingEm: 0.01, lineHeight: 0.92 };
const TAGLINE_FONT = { family: '"Space Mono"', weight: '700', stretch: 'normal', letterSpacingEm: 0.12 };
const BLUR_PX = 3;


/** Returns a Uint8Array (width*height) of alpha values 0..255. */
export function buildTitleMask(heroEl, titleEl, taglineEl, width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const g = canvas.getContext('2d', { willReadFrequently: true });
  g.fillStyle = g.strokeStyle = '#000';
  g.lineJoin = 'round';
  g.filter = `blur(${BLUR_PX}px)`;

  const heroRect = heroEl.getBoundingClientRect();
  const titleSize = parseFloat(getComputedStyle(titleEl).fontSize);
  const logo = titleEl?.querySelector('svg[data-logo]');
  if (logo) drawLogo(g, heroRect, logo, Math.max(12, titleSize * 0.15));
  else drawText(g, heroRect, titleEl, TITLE_FONT, Math.max(12, titleSize * 0.15));
  drawText(g, heroRect, taglineEl, TAGLINE_FONT, 12);

  const rgba = g.getImageData(0, 0, width, height).data;
  const alpha = new Uint8Array(width * height);
  for (let i = 0; i < alpha.length; i++) alpha[i] = rgba[i * 4 + 3];
  return alpha;
}

function drawText(g, heroRect, el, font, outlinePx) {
  if (!el) return;
  const rect = el.getBoundingClientRect();
  const size = parseFloat(getComputedStyle(el).fontSize);
  g.font = `${font.weight} ${size}px ${font.family}`;
  if ('fontStretch' in g) g.fontStretch = font.stretch;
  if ('letterSpacing' in g) g.letterSpacing = `${size * font.letterSpacingEm}px`;

  const lines = el.innerText.split('\n').filter((line) => line.trim());
  const lineHeight = font.lineHeight ? size * font.lineHeight : rect.height / lines.length;
  lines.forEach((line, i) => {
    const m = g.measureText(line);
    const ascent = m.fontBoundingBoxAscent ?? m.actualBoundingBoxAscent;
    const descent = m.fontBoundingBoxDescent ?? m.actualBoundingBoxDescent;
    const baseline = rect.top - heroRect.top + i * lineHeight + (lineHeight - ascent - descent) / 2 + ascent;
    const x = rect.left - heroRect.left;
    g.lineWidth = outlinePx;
    g.strokeText(line, x, baseline);
    g.fillText(line, x, baseline);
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
