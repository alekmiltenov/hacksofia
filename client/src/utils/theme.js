// Turns a colour theme (see THEMES in config.js) into what the page needs:
// CSS variables for the stylesheets, and colours for the hero banner.
//
// theme = { name, style: 'solid' | 'duo' | 'gradient' | 'mono', colors: ['#rrggbb', ...], animated?: boolean, mix? }
// 'mono' = black and white only: colors[0] is the ink. Light ink → white on black; dark ink → the whole page
// turns black on white. The hero keeps one look (no flash). mix ('pure' | 'mixed') says where page and ink
// swap: see the [data-mix] rules in global.css.

import { GRADIENT_FLOW_SECONDS } from '../config.js';

export const BLACK = '#0B0B0B';
export const WHITE = '#F2F2F2';
const GRADIENT_ANGLE = '120deg';

const isGradient = (theme) => theme.style === 'gradient' && theme.colors.length > 1;
export const isMono = (theme) => theme.style === 'mono';
/** Mono with dark ink: the page itself goes light. */
export const isLightPage = (theme) => isMono(theme) && luminance(theme.colors[0]) < 0.5;
function luminance(hex) {
  const n = parseInt(hex.slice(1), 16);
  return (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
}
export const isAnimated = (theme) => isGradient(theme) && Boolean(theme.animated);

/** CSS gradient through all theme colours. */
export const gradientCss = (colors, angle = GRADIENT_ANGLE) => `linear-gradient(${angle}, ${colors.join(', ')})`;

/**
 * CSS variables used across the stylesheets:
 *   --accent          main colour (text, borders, small details: always a solid colour)
 *   --accent-2        second colour (shadows; the second colour of a duo, the last colour of a gradient)
 *   --accent-fill     background for big accent areas (solid colour or gradient)
 *   --accent-fill-2   background for secondary accent areas (facts band, ticket stub)
 *   --accent-size     background-size for the fills (bigger when animated, so there is room to flow)
 *   --accent-anim     animation for the fills, or none
 *   --accent-on-dark  the accent inside parts that stay dark (white when the accent is black)
 *   --black, --white  page background and text (swapped for the black-on-white theme; greys are mixed from these)
 *   --page, --ink     the page and text colours again, for places that swap --black and --white (mono themes)
 */
export function themeCssVars(theme) {
  const [main] = theme.colors;
  const last = theme.colors.at(-1);
  const gradient = isGradient(theme);
  const animated = isAnimated(theme);
  const light = isLightPage(theme);
  return {
    '--black': light ? WHITE : BLACK,
    '--white': light ? BLACK : WHITE,
    '--page': light ? WHITE : BLACK,
    '--ink': light ? BLACK : WHITE,
    'color-scheme': light ? 'light' : 'dark',
    '--accent': main,
    '--accent-on-dark': light ? WHITE : main,
    '--accent-fill-on-dark': light ? WHITE : gradient ? gradientCss(theme.colors) : main,
    '--accent-2': theme.style === 'solid' ? main : last,
    '--accent-fill': gradient ? gradientCss(theme.colors) : main,
    '--accent-fill-2': gradient ? gradientCss([...theme.colors].reverse()) : theme.style === 'duo' ? last : main,
    '--accent-size': animated ? '300% 300%' : '100% 100%',
    '--accent-anim': animated ? `accent-flow ${GRADIENT_FLOW_SECONDS}s ease-in-out infinite alternate` : 'none',
  };
}

/**
 * Hero colours for the normal and the flashed ("inverted") state.
 *   background  CSS background of the hero
 *   text        solid colour for the title and button outline
 *   outline     thin outline around the title letters (off when the background is a gradient)
 *   dots        1–3 colours for the dots (several = gradient across the banner)
 */
export function heroColours(theme, inverted) {
  const [main] = theme.colors;
  if (theme.banner) {
    const paper = theme.banner;
    const ink = luminance(paper) < 0.5 ? (luminance(main) > 0.35 ? main : WHITE) : BLACK;
    return { background: paper, paper, text: ink, outline: paper, dots: [ink] };
  }
  if (isMono(theme)) {
    const paper = isLightPage(theme) ? WHITE : BLACK; // one fixed look: ink dots on paper, never swapped
    return { background: paper, paper, text: main, outline: paper, dots: [main] };
  }
  if (!inverted) {
    return { background: 'var(--accent-fill)', paper: main, text: BLACK, outline: isGradient(theme) ? 'transparent' : main, dots: [BLACK] };
  }
  const dots = isGradient(theme) ? theme.colors : [theme.style === 'duo' ? theme.colors.at(-1) : main];
  return { background: BLACK, paper: BLACK, text: dots[0], outline: BLACK, dots };
}

/** Animated gradients flow back and forth: 0 → 1 → 0 over two GRADIENT_FLOW_SECONDS, eased like CSS ease-in-out. */
export const flowPhase = (seconds) => 0.5 - 0.5 * Math.cos((Math.PI * seconds) / GRADIENT_FLOW_SECONDS);

/** True for a theme object we can safely use (e.g. one read back from localStorage). */
export function isValidTheme(theme) {
  return Boolean(
    theme &&
      typeof theme.name === 'string' &&
      ['solid', 'duo', 'gradient', 'mono'].includes(theme.style) &&
      (theme.style !== 'mono' || ['pure', 'mixed'].includes(theme.mix)) &&
      Array.isArray(theme.colors) &&
      theme.colors.length >= 1 &&
      theme.colors.length <= 3 &&
      theme.colors.every((c) => /^#[0-9a-f]{6}$/i.test(c)) &&
      (!theme.banner || /^#[0-9a-f]{6}$/i.test(theme.banner)),
  );
}

/** The line to paste into THEMES in config.js to make this theme the default. */
export function themeConfigLine(theme) {
  const animated = isAnimated(theme) ? ', animated: true' : '';
  const mix = isMono(theme) ? `, mix: '${theme.mix}'` : '';
  const banner = theme.banner ? `, banner: '${theme.banner.toUpperCase()}'` : '';
  const colors = theme.colors.map((c) => `'${c.toUpperCase()}'`).join(', ');
  return `{ name: '${theme.name}', style: '${theme.style}'${animated}${mix}, colors: [${colors}]${banner} },`;
}
