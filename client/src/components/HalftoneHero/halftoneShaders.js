// GLSL for webglRenderer.js: one point per dot, sized and coloured in the vertex shader.
import { CELL, PUSH_PX, SWAY_PX, SWELL_ADD_PX, SWELL_GROWTH, SWELL_RADIUS } from './halftoneGrid.js';

export const VERTEX_SHADER = `
attribute vec2 aPos; attribute float aValue; attribute float aRow; attribute float aFade;
uniform vec2 uSize; uniform float uScale; uniform vec2 uOffset; uniform float uTime; uniform float uMotion;
uniform vec3 uPointer; uniform float uGlitch; uniform float uSeed; uniform float uDpr; uniform float uMaxR;
uniform vec3 uInkA; uniform vec3 uInkB; uniform vec3 uInkC; uniform float uInkStops; uniform float uFlow;
varying float vRadius; varying float vSize; varying vec3 vColor;

// Dot colour at position t (0 = left edge, 1 = right edge) through 1–3 colour stops.
vec3 ink(float t) {
  if (uFlow >= 0.0) t = t / 3.0 + uFlow * 2.0 / 3.0; // same window as the CSS background-size: 300%
  if (uInkStops < 1.5) return uInkA;
  if (uInkStops < 2.5) return mix(uInkA, uInkB, t);
  return t < 0.5 ? mix(uInkA, uInkB, t * 2.0) : mix(uInkB, uInkC, t * 2.0 - 1.0);
}

void main() {
  float sway = sin(uTime * 1.1 + aRow * 0.42) * ${SWAY_PX} * uMotion;
  if (uGlitch > 0.5 && mod(aRow * 7919.0 + uSeed, 9.0) < 2.0) sway += (mod(aRow * 131.0, 17.0) - 8.0) * 6.0;
  vec2 p = uOffset + (aPos + vec2(sway, 0.0)) * uScale;
  vec2 d = p - uPointer.xy;
  float d2 = dot(d, d);
  float swell = uPointer.z > 0.002 ? uPointer.z * exp(-d2 / ${SWELL_RADIUS * SWELL_RADIUS}.0) : 0.0;
  float breathe = 1.0 + 0.12 * uMotion * sin(uTime * 1.7 + p.x * 0.012 + p.y * 0.021);
  float r = min((aValue * ${CELL}.0 * 0.72 * breathe + swell * ${SWELL_ADD_PX.toFixed(3)}) * (1.0 + ${SWELL_GROWTH.toFixed(3)} * swell) * aFade * uScale, uMaxR);
  p += d / (sqrt(d2) + 1.0) * swell * ${PUSH_PX}.0;
  gl_Position = vec4(p.x / uSize.x * 2.0 - 1.0, 1.0 - p.y / uSize.y * 2.0, 0.0, 1.0);
  vColor = ink(clamp(p.x / uSize.x, 0.0, 1.0));
  vRadius = r * uDpr;
  vSize = (r * 2.0 + 1.5) * uDpr;
  gl_PointSize = r < 0.35 ? 0.0 : vSize;
}`;

export const FRAGMENT_SHADER = `
precision mediump float;
varying float vRadius; varying float vSize; varying vec3 vColor;
void main() {
  float alpha = clamp(vRadius - length(gl_PointCoord - 0.5) * vSize + 0.5, 0.0, 1.0);
  if (alpha <= 0.0) discard;
  gl_FragColor = vec4(vColor * alpha, alpha);
}`;
