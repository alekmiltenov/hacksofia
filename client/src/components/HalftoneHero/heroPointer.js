// Where the hero's swollen spot is: the mouse or finger, else a ball the phone tilt rolls, else (touch screens) a slow wander.

// The rolling ball, per ms so it moves the same at any frame rate
const PUSH = 0.001; // speed (px/ms) gained each ms at full tilt
const SPEED_KEPT = 0.9988;
const BOUNCE = 0.35; // share of the speed kept at an edge

/** Tracks the mouse/finger over the hero into `input`. `isActive()` false = ignore moves. */
export function listenPointer(hero, input, isActive) {
  let rect = null;
  const clearRect = () => { rect = null; };
  const move = (e) => {
    if (!isActive()) return;
    rect ??= hero.getBoundingClientRect();
    input.targetX = e.clientX - rect.left;
    input.targetY = e.clientY - rect.top;
    if (!input.held) { input.x = input.targetX; input.y = input.targetY; }
    input.held = true;
  };
  const release = () => { input.held = false; };
  const releaseTouch = (e) => { if (e.pointerType === 'touch') release(); };
  window.addEventListener('scroll', clearRect, { capture: true, passive: true });
  hero.addEventListener('pointermove', move);
  hero.addEventListener('pointerleave', release);
  hero.addEventListener('pointercancel', release);
  hero.addEventListener('pointerup', releaseTouch);
  return {
    clearRect,
    release,
    stop() {
      window.removeEventListener('scroll', clearRect, true);
      hero.removeEventListener('pointermove', move);
      hero.removeEventListener('pointerleave', release);
      hero.removeEventListener('pointercancel', release);
      hero.removeEventListener('pointerup', releaseTouch);
    },
  };
}

/** Moves the frame's pointer and tilt shift; `dt` is ms since the last draw. */
export function steerPointer(f, input, tilt, touch, dt) {
  const pace = dt / (1000 / 60);
  const shiftEase = 1 - 0.94 ** pace;
  const isRolling = !input.held && tilt.active;
  let strength = Number(input.held || isRolling);
  input.x ??= f.width / 2;
  input.y ??= f.height / 2;
  if (isRolling) {
    roll(input, tilt, f, dt);
  } else {
    if (!input.held && touch) {
      input.targetX = f.width * (0.55 + 0.33 * Math.sin(f.time * 0.31));
      input.targetY = f.height * (0.55 + 0.3 * Math.sin(f.time * 0.47 + 1));
      strength = 0.8;
    }
    const positionEase = 1 - 0.88 ** pace;
    input.x += (input.targetX - input.x) * positionEase;
    input.y += (input.targetY - input.y) * positionEase;
    input.speedX = input.speedY = 0;
  }
  f.pointer.x = input.x;
  f.pointer.y = input.y;
  f.pointer.strength += (strength - f.pointer.strength) * (1 - 0.95 ** pace);
  f.shift.x += ((tilt.active ? tilt.x * 6 : 0) - f.shift.x) * shiftEase;
  f.shift.y += ((tilt.active ? tilt.y * 4 : 0) - f.shift.y) * shiftEase;
}

// Tilt changes the ball's speed, not its place: it rolls on until the phone is tilted back.
function roll(ball, tilt, { width, height }, dt) {
  const kept = SPEED_KEPT ** dt;
  ball.speedX = (ball.speedX + tilt.x * PUSH * dt) * kept;
  ball.speedY = (ball.speedY + tilt.y * PUSH * dt) * kept;
  const x = ball.x + ball.speedX * dt;
  const y = ball.y + ball.speedY * dt;
  ball.x = Math.max(width * 0.08, Math.min(width * 0.92, x));
  ball.y = Math.max(height * 0.1, Math.min(height * 0.9, y));
  if (ball.x !== x) ball.speedX *= -BOUNCE;
  if (ball.y !== y) ball.speedY *= -BOUNCE;
}
