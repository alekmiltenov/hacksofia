// Draws the halftone dots on a transparent canvas (the hero's CSS background shows through).
// Uses the GPU (WebGL) when available, otherwise a plain 2D canvas.
// The hero owns the canvas and calls renderer.draw(frame) and renderer.destroy(). `grid` is a dot picture made by scripts/make-dot-grid.py (dotGrid.js is the default).
//
// frame = {
//   width, height, dpr, layout,        canvas size in CSS px and pixel ratio
//   time,                      seconds, drives the gentle sway
//   ink,                       1–3 '#rrggbb' dot colours; several = a gradient from left to right
//   inkFlow,                   null, or 0..1 to slide the gradient (animated themes, matches the CSS flow)
//   pointer: { x, y, strength },  swollen spot (mouse, finger, tilt or auto-wander)
//   shift: { x, y },           small parallax shift (phone tilt)
//   motion,                    1 = animate, 0 = still (reduced motion)
//   glitch, glitchSeed,        short row-jump effect during the flash
//   whiteFlash,                paint the whole canvas white this frame
//   fade,                      Float32Array, per-dot size factor (0..1) for the gap around the title
//   lite,                      draw fewer, bigger dots (very slow devices, 2D only)
// }

import { DOT_GRID } from './dotGrid.js';

// Every grid made by the script has the same shape, so the shape is shared; only the dot values differ.
const { cols: COLS, rows: ROWS, cell: CELL } = DOT_GRID;
const DOT_COUNT = COLS * ROWS;
const DEFAULT_FOCUS_X = 640; // design-space x kept in view on narrow screens (a grid can set its own focusX)

const SWAY_PX = 2.4; // how far rows drift sideways
const SWELL_RADIUS = 130; // size of the swollen spot, px
const SWELL_GROWTH = 0.5; // dots in the spot grow up to 50%...
const SWELL_ADD_PX = 0.9; // ...plus this much, so even light dots show up
const MAX_RADIUS = 0.87; // biggest dot, as a share of the grid cell: keeps the spot from merging into solid black
const PUSH_PX = 7; // how far dots get pushed away from the spot

/** Fits the 1200x480 design over the hero like CSS "cover", keeping the picture's focus point in view. */
export function coverLayout(width, height, focusX = DEFAULT_FOCUS_X) {
  const scale = Math.max(width / DOT_GRID.width, height / DOT_GRID.height) * 1.03;
  const x = Math.min(0, Math.max(width - DOT_GRID.width * scale, width * 0.6 - focusX * scale));
  const y = Math.min(0, Math.max(height - DOT_GRID.height * scale, (height - DOT_GRID.height * scale) / 2));
  return { scale, x, y };
}

const positions = new Float32Array(DOT_COUNT * 3);
for (let i = 0; i < DOT_COUNT; i++) {
  const row = Math.floor(i / COLS);
  positions[i * 3] = (i % COLS) * CELL + (row % 2 ? CELL / 2 : 0) + CELL / 2;
  positions[i * 3 + 1] = row * CELL + CELL / 2;
  positions[i * 3 + 2] = row;
}

const hexToRgb = (hex) => {
  const n = parseInt(hex.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};

/* ------------------------------------------------------------------ WebGL */

const VERTEX_SHADER = `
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

const FRAGMENT_SHADER = `
precision mediump float;
varying float vRadius; varying float vSize; varying vec3 vColor;
void main() {
  float alpha = clamp(vRadius - length(gl_PointCoord - 0.5) * vSize + 0.5, 0.0, 1.0);
  if (alpha <= 0.0) discard;
  gl_FragColor = vec4(vColor * alpha, alpha);
}`;

export function createWebGLRenderer(canvas, grid) {
  const gl = canvas.getContext('webgl', { antialias: false, alpha: true, powerPreference: 'low-power' });
  if (!gl || gl.isContextLost()) return null;

  const shaders = [];
  let program, dotsBuffer, fadeBuffer, visibleBuffer;
  const destroy = () => {
    for (const shader of shaders) gl.deleteShader(shader);
    if (program) { gl.useProgram(null); gl.deleteProgram(program); }
    if (dotsBuffer) gl.deleteBuffer(dotsBuffer);
    if (fadeBuffer) gl.deleteBuffer(fadeBuffer);
    if (visibleBuffer) gl.deleteBuffer(visibleBuffer);
  };
  const compile = (type, source) => {
    const shader = gl.createShader(type);
    if (!shader) throw new Error('Could not allocate a shader');
    shaders.push(shader);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
    return shader;
  };

  try {
    program = gl.createProgram();
    if (!program) return null;
    gl.attachShader(program, compile(gl.VERTEX_SHADER, VERTEX_SHADER));
    gl.attachShader(program, compile(gl.FRAGMENT_SHADER, FRAGMENT_SHADER));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
    for (const shader of shaders) { gl.detachShader(program, shader); gl.deleteShader(shader); }
    shaders.length = 0;
    gl.useProgram(program);

    // Static per-dot data: position x, y, darkness, row.
    const dots = new Float32Array(DOT_COUNT * 4);
    for (let i = 0; i < DOT_COUNT; i++) {
      dots[i * 4] = positions[i * 3];
      dots[i * 4 + 1] = positions[i * 3 + 1];
      dots[i * 4 + 2] = grid.values[i];
      dots[i * 4 + 3] = positions[i * 3 + 2];
    }
    const attribute = (name, size, stride, offset) => {
      const location = gl.getAttribLocation(program, name);
      gl.enableVertexAttribArray(location);
      gl.vertexAttribPointer(location, size, gl.FLOAT, false, stride, offset);
    };
    dotsBuffer = gl.createBuffer();
    if (!dotsBuffer) throw new Error('Could not allocate the dot buffer');
    gl.bindBuffer(gl.ARRAY_BUFFER, dotsBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, dots, gl.STATIC_DRAW);
    attribute('aPos', 2, 16, 0);
    attribute('aValue', 1, 16, 8);
    attribute('aRow', 1, 16, 12);

    // Per-dot fade (gap around the title). Only re-uploaded when it changes.
    fadeBuffer = gl.createBuffer();
    if (!fadeBuffer) throw new Error('Could not allocate the fade buffer');
    gl.bindBuffer(gl.ARRAY_BUFFER, fadeBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(DOT_COUNT).fill(1), gl.DYNAMIC_DRAW);
    attribute('aFade', 1, 4, 0);
    visibleBuffer = gl.createBuffer();
    if (!visibleBuffer) throw new Error('Could not allocate the visibility buffer');
    let lastLayout;
    let visibleCount = 0;
    let uploadedFade = null;
    let lastInk;
    let lastWidth = 0;
    let lastHeight = 0;

    const u = Object.fromEntries(
      ['uSize', 'uScale', 'uOffset', 'uTime', 'uMotion', 'uPointer', 'uGlitch', 'uSeed', 'uDpr', 'uMaxR',
        'uInkA', 'uInkB', 'uInkC', 'uInkStops', 'uFlow']
        .map((name) => [name, gl.getUniformLocation(program, name)]),
    );
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

    return {
      kind: 'webgl',
      draw(f) {
        if (canvas.width !== lastWidth || canvas.height !== lastHeight) {
          lastWidth = canvas.width;
          lastHeight = canvas.height;
          gl.viewport(0, 0, lastWidth, lastHeight);
        }
        if (f.whiteFlash) {
          gl.clearColor(1, 1, 1, 1);
          gl.clear(gl.COLOR_BUFFER_BIT);
          return;
        }
        if (f.fade && f.fade !== uploadedFade) {
          gl.bindBuffer(gl.ARRAY_BUFFER, fadeBuffer);
          gl.bufferSubData(gl.ARRAY_BUFFER, 0, f.fade);
          uploadedFade = f.fade;
        }
        const { layout } = f;
        if (layout !== lastLayout) {
          const visible = getVisibleDots(f.width, f.height, layout);
          gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, visibleBuffer);
          gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, visible, gl.STATIC_DRAW);
          visibleCount = visible.length;
          lastLayout = layout;
        }
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.uniform2f(u.uSize, f.width, f.height);
        gl.uniform1f(u.uScale, layout.scale);
        gl.uniform2f(u.uOffset, layout.x - f.shift.x, layout.y - f.shift.y);
        gl.uniform1f(u.uTime, f.time);
        gl.uniform1f(u.uMotion, f.motion);
        gl.uniform3f(u.uPointer, f.pointer.x, f.pointer.y, f.pointer.strength);
        gl.uniform1f(u.uGlitch, f.glitch ? 1 : 0);
        gl.uniform1f(u.uSeed, f.glitchSeed);
        gl.uniform1f(u.uDpr, f.dpr);
        gl.uniform1f(u.uMaxR, CELL * MAX_RADIUS * layout.scale);
        if (f.ink !== lastInk) {
          const [a, b = a, c = b] = f.ink;
          gl.uniform3f(u.uInkA, ...hexToRgb(a));
          gl.uniform3f(u.uInkB, ...hexToRgb(b));
          gl.uniform3f(u.uInkC, ...hexToRgb(c));
          gl.uniform1f(u.uInkStops, f.ink.length);
          lastInk = f.ink;
        }
        gl.uniform1f(u.uFlow, f.inkFlow ?? -1);
        gl.drawElements(gl.POINTS, visibleCount, gl.UNSIGNED_SHORT, 0);
      },
      destroy,
    };
  } catch {
    destroy();
    return null;
  }
}

function getVisibleDots(width, height, { x, y, scale }) {
  // Leave room for the largest flash jitter, swell, and tilt offsets.
  const radius = CELL * MAX_RADIUS * scale;
  const marginX = (48 + SWAY_PX) * scale + 6 + PUSH_PX + radius + 2;
  const marginY = 4 + PUSH_PX + radius + 2;
  const visible = new Uint16Array(DOT_COUNT);
  let count = 0;
  for (let i = 0; i < DOT_COUNT; i++) {
    const px = x + positions[i * 3] * scale;
    const py = y + positions[i * 3 + 1] * scale;
    if (px >= -marginX && px <= width + marginX && py >= -marginY && py <= height + marginY) visible[count++] = i;
  }
  return visible.subarray(0, count);
}

/* -------------------------------------------------------------- 2D canvas */

export function createCanvasRenderer(canvas, grid) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  let lastInk, lastFlow, lastWidth, lastDpr, fill;
  return {
    kind: 'canvas2d',
    draw(f) {
      ctx.setTransform(f.dpr, 0, 0, f.dpr, 0, 0);
      if (f.whiteFlash) {
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, f.width, f.height);
        return;
      }
      const { layout } = f;
      const scale = layout.scale;
      const step = f.lite ? 2 : 1; // lite: every other row and column...
      const grow = f.lite ? 1.85 : 1; // ...with bigger dots
      const maxR = CELL * MAX_RADIUS * scale * grow;
      const { x: px, y: py, strength } = f.pointer;
      const hasPointer = strength > 0.002;

      ctx.clearRect(0, 0, f.width, f.height);
      if (f.ink !== lastInk || f.inkFlow !== lastFlow || f.width !== lastWidth || f.dpr !== lastDpr) {
        fill = inkStyle(ctx, f);
        lastInk = f.ink;
        lastFlow = f.inkFlow;
        lastWidth = f.width;
        lastDpr = f.dpr;
      }
      ctx.fillStyle = fill;
      ctx.beginPath();
      for (let row = 0; row < ROWS; row += step) {
        const y = layout.y - f.shift.y + (row * CELL + CELL / 2) * scale;
        if (y < -10 || y > f.height + 10) continue;
        let sway = Math.sin(f.time * 1.1 + row * 0.42) * SWAY_PX * f.motion;
        if (f.glitch && (row * 7919 + f.glitchSeed) % 9 < 2) sway += (((row * 131) % 17) - 8) * 6;
        const left = layout.x - f.shift.x + ((row % 2 ? CELL / 2 : 0) + CELL / 2 + sway) * scale;
        const stride = CELL * scale;
        const first = Math.max(0, Math.ceil((-10 - left) / (stride * step)) * step);
        const end = Math.min(COLS, Math.floor((f.width + 10 - left) / stride) + 1);
        for (let col = first; col < end; col += step) {
          const i = row * COLS + col;
          const x = left + col * stride;
          const dx = x - px;
          const dy = y - py;
          const d2 = dx * dx + dy * dy;
          const swell = hasPointer ? strength * Math.exp(-d2 / (SWELL_RADIUS * SWELL_RADIUS)) : 0;
          const value = grid.values[i];
          if (value < 0.02 && swell < 0.05) continue;
          const breathe = 1 + 0.12 * f.motion * Math.sin(f.time * 1.7 + x * 0.012 + y * 0.021);
          const fade = f.fade ? f.fade[i] : 1;
          const r = Math.min((value * CELL * 0.72 * breathe + swell * SWELL_ADD_PX) * (1 + SWELL_GROWTH * swell) * fade * scale * grow, maxR);
          if (r < 0.35) continue;
          const push = swell ? (swell * PUSH_PX) / (Math.sqrt(d2) + 1) : 0;
          ctx.moveTo(x + dx * push + r, y + dy * push);
          ctx.arc(x + dx * push, y + dy * push, r, 0, Math.PI * 2);
        }
      }
      ctx.fill();
    },

  };
}

/** 2D canvas fill: one colour, or a left-to-right gradient (slid along for animated themes, like the GL version). */
function inkStyle(ctx, f) {
  if (f.ink.length === 1) return f.ink[0];
  const start = f.inkFlow == null ? 0 : -2 * f.inkFlow * f.width;
  const end = f.inkFlow == null ? f.width : (3 - 2 * f.inkFlow) * f.width;
  const gradient = ctx.createLinearGradient(start, 0, end, 0);
  for (let i = 0; i < f.ink.length; i++) gradient.addColorStop(i / (f.ink.length - 1), f.ink[i]);
  return gradient;
}

/** Per-dot size factor from the alpha channel of the knockout mask. */
export function fadeFromMask(mask, width, height, layout) {
  if (!mask) return null;
  const fade = new Float32Array(DOT_COUNT);
  for (let i = 0; i < DOT_COUNT; i++) {
    const x = Math.floor(layout.x + positions[i * 3] * layout.scale);
    const y = Math.floor(layout.y + positions[i * 3 + 1] * layout.scale);
    const inside = x >= 0 && x < width && y >= 0 && y < height;
    fade[i] = inside ? 1 - mask[(y * width + x) * 4 + 3] / 255 : 1;
  }
  return fade;
}
