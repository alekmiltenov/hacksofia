// Draws the halftone dots on a transparent canvas (the hero's CSS background shows through).
// Uses the GPU (WebGL) when available, otherwise a plain 2D canvas.
// The component only calls: createRenderer(canvas, grid), then renderer.draw(frame) every animation frame,
// and renderer.destroy(). `grid` is a dot picture made by scripts/make-dot-grid.py (dotGrid.js is the default).
//
// frame = {
//   width, height, dpr,        canvas size in CSS px and pixel ratio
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
export const DOT_COUNT = COLS * ROWS;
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

/** Rest position of dot i in design space. */
function dotPosition(i) {
  const row = Math.floor(i / COLS);
  const col = i % COLS;
  return [col * CELL + (row % 2 ? CELL / 2 : 0) + CELL / 2, row * CELL + CELL / 2, row];
}

const hexToRgb = (hex) => {
  const n = parseInt(hex.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};

export function createRenderer(canvas, grid = DOT_GRID) {
  return createWebGLRenderer(canvas, grid) ?? createCanvasRenderer(canvas, grid);
}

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
  float swell = uPointer.z * exp(-d2 / ${SWELL_RADIUS * SWELL_RADIUS}.0);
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

function createWebGLRenderer(canvas, grid) {
  const gl = canvas.getContext('webgl', { antialias: false, alpha: true, powerPreference: 'low-power' });
  if (!gl) return null;

  const compile = (type, source) => {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
    return shader;
  };

  try {
    const program = gl.createProgram();
    gl.attachShader(program, compile(gl.VERTEX_SHADER, VERTEX_SHADER));
    gl.attachShader(program, compile(gl.FRAGMENT_SHADER, FRAGMENT_SHADER));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);

    // Static per-dot data: position x, y, darkness, row.
    const dots = new Float32Array(DOT_COUNT * 4);
    for (let i = 0; i < DOT_COUNT; i++) {
      const [x, y, row] = dotPosition(i);
      dots.set([x, y, grid.values[i], row], i * 4);
    }
    const attribute = (name, size, stride, offset) => {
      const location = gl.getAttribLocation(program, name);
      gl.enableVertexAttribArray(location);
      gl.vertexAttribPointer(location, size, gl.FLOAT, false, stride, offset);
    };
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, dots, gl.STATIC_DRAW);
    attribute('aPos', 2, 16, 0);
    attribute('aValue', 1, 16, 8);
    attribute('aRow', 1, 16, 12);

    // Per-dot fade (gap around the title). Only re-uploaded when it changes.
    const fadeBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, fadeBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(DOT_COUNT).fill(1), gl.DYNAMIC_DRAW);
    attribute('aFade', 1, 4, 0);
    let uploadedFade = null;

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
        gl.viewport(0, 0, canvas.width, canvas.height);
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
        const layout = coverLayout(f.width, f.height, grid.focusX);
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
        const [a, b = a, c = b] = f.ink;
        gl.uniform3f(u.uInkA, ...hexToRgb(a));
        gl.uniform3f(u.uInkB, ...hexToRgb(b));
        gl.uniform3f(u.uInkC, ...hexToRgb(c));
        gl.uniform1f(u.uInkStops, f.ink.length);
        gl.uniform1f(u.uFlow, f.inkFlow ?? -1);
        gl.drawArrays(gl.POINTS, 0, DOT_COUNT);
      },
      destroy() {
        // The context stays attached to the canvas; React may mount the hero again on the same canvas.
      },
    };
  } catch (error) {
    console.warn('HalftoneHero: WebGL unavailable, using 2D canvas.', error);
    return null;
  }
}

/* -------------------------------------------------------------- 2D canvas */

function createCanvasRenderer(canvas, grid) {
  const ctx = canvas.getContext('2d');
  return {
    kind: 'canvas2d',
    draw(f) {
      ctx.setTransform(f.dpr, 0, 0, f.dpr, 0, 0);
      if (f.whiteFlash) {
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, f.width, f.height);
        return;
      }
      const layout = coverLayout(f.width, f.height, grid.focusX);
      const scale = layout.scale;
      const step = f.lite ? 2 : 1; // lite: every other row and column...
      const grow = f.lite ? 1.85 : 1; // ...with bigger dots
      const maxR = CELL * MAX_RADIUS * scale * grow;
      const { x: px, y: py, strength } = f.pointer;

      ctx.clearRect(0, 0, f.width, f.height);
      ctx.fillStyle = inkStyle(ctx, f);
      ctx.beginPath();
      for (let row = 0; row < ROWS; row += step) {
        const y = layout.y - f.shift.y + (row * CELL + CELL / 2) * scale;
        if (y < -10 || y > f.height + 10) continue;
        let sway = Math.sin(f.time * 1.1 + row * 0.42) * SWAY_PX * f.motion;
        if (f.glitch && (row * 7919 + f.glitchSeed) % 9 < 2) sway += (((row * 131) % 17) - 8) * 6;
        for (let col = 0; col < COLS; col += step) {
          const i = row * COLS + col;
          const x = layout.x - f.shift.x + (col * CELL + (row % 2 ? CELL / 2 : 0) + CELL / 2 + sway) * scale;
          if (x < -10 || x > f.width + 10) continue;
          const dx = x - px;
          const dy = y - py;
          const d2 = dx * dx + dy * dy;
          const swell = strength * Math.exp(-d2 / (SWELL_RADIUS * SWELL_RADIUS));
          const value = grid.values[i];
          if (value < 0.02 && swell < 0.05) continue;
          const breathe = 1 + 0.12 * f.motion * Math.sin(f.time * 1.7 + x * 0.012 + y * 0.021);
          const fade = f.fade ? f.fade[i] : 1;
          const r = Math.min((value * CELL * 0.72 * breathe + swell * SWELL_ADD_PX) * (1 + SWELL_GROWTH * swell) * fade * scale * grow, maxR);
          if (r < 0.35) continue;
          const push = (swell * PUSH_PX) / (Math.sqrt(d2) + 1);
          ctx.moveTo(x + dx * push + r, y + dy * push);
          ctx.arc(x + dx * push, y + dy * push, r, 0, Math.PI * 2);
        }
      }
      ctx.fill();
    },
    destroy() {},
  };
}

/** 2D canvas fill: one colour, or a left-to-right gradient (slid along for animated themes, like the GL version). */
function inkStyle(ctx, f) {
  if (f.ink.length === 1) return f.ink[0];
  const start = f.inkFlow == null ? 0 : -2 * f.inkFlow * f.width;
  const end = f.inkFlow == null ? f.width : (3 - 2 * f.inkFlow) * f.width;
  const gradient = ctx.createLinearGradient(start, 0, end, 0);
  f.ink.forEach((colour, i) => gradient.addColorStop(i / (f.ink.length - 1), colour));
  return gradient;
}

/** Per-dot size factor from a knockout mask (alpha 0..255 in hero pixels). */
export function fadeFromMask(mask, width, height, focusX) {
  const layout = coverLayout(width, height, focusX);
  const fade = new Float32Array(DOT_COUNT);
  for (let i = 0; i < DOT_COUNT; i++) {
    const [gx, gy] = dotPosition(i);
    const x = Math.floor(layout.x + gx * layout.scale);
    const y = Math.floor(layout.y + gy * layout.scale);
    const inside = x >= 0 && x < width && y >= 0 && y < height;
    fade[i] = inside ? 1 - mask[y * width + x] / 255 : 1;
  }
  return fade;
}
