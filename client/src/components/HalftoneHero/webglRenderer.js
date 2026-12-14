// Draws the halftone dots with the GPU. Returns null when WebGL is missing or fails, so the hero falls back to canvasRenderer.js.
// The frame it draws is described in halftoneGrid.js.
import { CELL, DOT_COUNT, DOT_POSITIONS, MAX_RADIUS, PUSH_PX, SWAY_PX } from './halftoneGrid.js';
import { FRAGMENT_SHADER, VERTEX_SHADER } from './halftoneShaders.js';

const UNIFORMS = ['uSize', 'uScale', 'uOffset', 'uTime', 'uMotion', 'uPointer', 'uGlitch', 'uSeed', 'uDpr', 'uMaxR',
  'uInkA', 'uInkB', 'uInkC', 'uInkStops', 'uFlow'];

export function createWebGLRenderer(canvas, grid) {
  const gl = canvas.getContext('webgl', { antialias: false, alpha: true, powerPreference: 'low-power' });
  if (!gl || gl.isContextLost()) return null;

  // Everything allocated on the GPU, so a failed setup and destroy() both free all of it.
  const owned = { program: null, shaders: [], buffers: [] };
  const destroy = () => {
    for (const shader of owned.shaders) gl.deleteShader(shader);
    for (const buffer of owned.buffers) gl.deleteBuffer(buffer);
    if (owned.program) { gl.useProgram(null); gl.deleteProgram(owned.program); }
  };

  try {
    const program = linkProgram(gl, owned);
    uploadDots(gl, program, grid, owned);
    const state = {
      gl,
      canvas,
      fadeBuffer: createFadeBuffer(gl, program, owned),
      visibleBuffer: createBuffer(gl, owned),
      u: Object.fromEntries(UNIFORMS.map((name) => [name, gl.getUniformLocation(program, name)])),
      width: 0,
      height: 0,
      uploadedFade: null,
      layout: null,
      visibleCount: 0,
      ink: null,
    };
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    return { kind: 'webgl', draw: (f) => draw(state, f), destroy };
  } catch {
    destroy();
    return null;
  }
}

function draw(state, f) {
  const { gl, canvas } = state;
  if (canvas.width !== state.width || canvas.height !== state.height) {
    state.width = canvas.width;
    state.height = canvas.height;
    gl.viewport(0, 0, state.width, state.height);
  }
  if (f.whiteFlash) {
    gl.clearColor(1, 1, 1, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    return;
  }
  syncBuffers(state, f);
  gl.clearColor(0, 0, 0, 0);
  gl.clear(gl.COLOR_BUFFER_BIT);
  setUniforms(state, f);
  gl.drawElements(gl.POINTS, state.visibleCount, gl.UNSIGNED_SHORT, 0);
}

// The fade and the list of on-screen dots change only on resize, so they are uploaded only then.
function syncBuffers(state, f) {
  const { gl } = state;
  if (f.fade && f.fade !== state.uploadedFade) {
    gl.bindBuffer(gl.ARRAY_BUFFER, state.fadeBuffer);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, f.fade);
    state.uploadedFade = f.fade;
  }
  if (f.layout !== state.layout) {
    const visible = getVisibleDots(f.width, f.height, f.layout);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, state.visibleBuffer);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, visible, gl.STATIC_DRAW);
    state.visibleCount = visible.length;
    state.layout = f.layout;
  }
}

function setUniforms(state, f) {
  const { gl, u } = state;
  const { layout } = f;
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
  if (f.ink !== state.ink) {
    const [a, b = a, c = b] = f.ink;
    gl.uniform3f(u.uInkA, ...hexToRgb(a));
    gl.uniform3f(u.uInkB, ...hexToRgb(b));
    gl.uniform3f(u.uInkC, ...hexToRgb(c));
    gl.uniform1f(u.uInkStops, f.ink.length);
    state.ink = f.ink;
  }
  gl.uniform1f(u.uFlow, f.inkFlow ?? -1);
}

function linkProgram(gl, owned) {
  const program = gl.createProgram();
  if (!program) throw new Error('Could not allocate a program');
  owned.program = program;
  gl.attachShader(program, compileShader(gl, owned, gl.VERTEX_SHADER, VERTEX_SHADER));
  gl.attachShader(program, compileShader(gl, owned, gl.FRAGMENT_SHADER, FRAGMENT_SHADER));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
  for (const shader of owned.shaders) { gl.detachShader(program, shader); gl.deleteShader(shader); }
  owned.shaders.length = 0;
  gl.useProgram(program);
  return program;
}

function compileShader(gl, owned, type, source) {
  const shader = gl.createShader(type);
  if (!shader) throw new Error('Could not allocate a shader');
  owned.shaders.push(shader);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
  return shader;
}

// Static per-dot data: position x, y, darkness, row.
function uploadDots(gl, program, grid, owned) {
  const dots = new Float32Array(DOT_COUNT * 4);
  for (let i = 0; i < DOT_COUNT; i++) {
    dots[i * 4] = DOT_POSITIONS[i * 3];
    dots[i * 4 + 1] = DOT_POSITIONS[i * 3 + 1];
    dots[i * 4 + 2] = grid.values[i];
    dots[i * 4 + 3] = DOT_POSITIONS[i * 3 + 2];
  }
  gl.bindBuffer(gl.ARRAY_BUFFER, createBuffer(gl, owned));
  gl.bufferData(gl.ARRAY_BUFFER, dots, gl.STATIC_DRAW);
  setAttribute(gl, program, 'aPos', 2, 16, 0);
  setAttribute(gl, program, 'aValue', 1, 16, 8);
  setAttribute(gl, program, 'aRow', 1, 16, 12);
}

// Per-dot fade (gap around the title), all 1 until the first mask arrives.
function createFadeBuffer(gl, program, owned) {
  const buffer = createBuffer(gl, owned);
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(DOT_COUNT).fill(1), gl.DYNAMIC_DRAW);
  setAttribute(gl, program, 'aFade', 1, 4, 0);
  return buffer;
}

function createBuffer(gl, owned) {
  const buffer = gl.createBuffer();
  if (!buffer) throw new Error('Could not allocate a buffer');
  owned.buffers.push(buffer);
  return buffer;
}

function setAttribute(gl, program, name, size, stride, offset) {
  const location = gl.getAttribLocation(program, name);
  gl.enableVertexAttribArray(location);
  gl.vertexAttribPointer(location, size, gl.FLOAT, false, stride, offset);
}

function getVisibleDots(width, height, { x, y, scale }) {
  // Leave room for the largest flash jitter, swell, and tilt offsets.
  const radius = CELL * MAX_RADIUS * scale;
  const marginX = (48 + SWAY_PX) * scale + 6 + PUSH_PX + radius + 2;
  const marginY = 4 + PUSH_PX + radius + 2;
  const visible = new Uint16Array(DOT_COUNT);
  let count = 0;
  for (let i = 0; i < DOT_COUNT; i++) {
    const px = x + DOT_POSITIONS[i * 3] * scale;
    const py = y + DOT_POSITIONS[i * 3 + 1] * scale;
    if (px >= -marginX && px <= width + marginX && py >= -marginY && py <= height + marginY) visible[count++] = i;
  }
  return visible.subarray(0, count);
}

function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}
