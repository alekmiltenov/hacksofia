// Tints the S in the browser-tab icon to the visitor's colour theme.
// public/favicon.svg stays the black-and-white default (first paint, and the mono themes).

import { isMono } from './theme.js';

const INK = 'fill="#F2F2F2"'; // the S in public/favicon.svg
let iconSvg = null;
let latestCall = 0;

function loadIconSvg() {
  if (!iconSvg) {
    iconSvg = fetch('/favicon.svg')
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.text();
      })
      .catch((err) => {
        iconSvg = null; // allow retry on later theme changes
        throw err;
      });
  }
  return iconSvg;
}

export async function tintFavicon(theme) {
  const callId = ++latestCall;
  const link = document.querySelector('link[rel="icon"][type="image/svg+xml"]');
  if (!link) return;
  if (isMono(theme)) {
    link.href = '/favicon.svg';
    return;
  }
  const svg = await loadIconSvg();
  if (callId !== latestCall) return; // superseded by a newer theme change
  link.href = `data:image/svg+xml,${encodeURIComponent(tint(svg, theme))}`;
}

function tint(svg, theme) {
  if (theme.style !== 'gradient' || theme.colors.length < 2) return svg.replace(INK, `fill="${theme.colors[0]}"`);
  const stops = theme.colors
    .map((color, i) => `<stop offset="${i / (theme.colors.length - 1)}" stop-color="${color}"/>`)
    .join('');
  const defs = `<defs><linearGradient id="ink" x1="0" y1="0" x2="1" y2="1">${stops}</linearGradient></defs>`;
  return svg.replace(INK, 'fill="url(#ink)"').replace(/(<svg[^>]*>)/, `$1${defs}`);
}
