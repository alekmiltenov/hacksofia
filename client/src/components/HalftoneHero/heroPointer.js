// Where the hero's swollen spot is: the mouse or finger (and after a tap, the tapped place), else a ball the phone tilt rolls, else (touch screens) a slow wander.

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
    // A mouse's spot is hidden until it moves, so it starts under the cursor. On a touch screen the spot is
    // always shown, so it slides to the finger.
    if (!input.held && e.pointerType !== 'touch') { input.x = input.targetX; input.y = input.targetY; }
    input.held = true;
  };
  // After a tap the spot slides on to the tapped place first.
  const letGo = (e) => {
    input.held = false;
    input.isSettling = e.pointerType === 'touch';
  };
  const letGoTouch = (e) => { if (e.pointerType === 'touch') letGo(e); };
  window.addEventListener('scroll', clearRect, { capture: true, passive: true });
  hero.addEventListener('pointerdown', move);
  hero.addEventListener('pointermove', move);
  hero.addEventListener('pointerleave', letGo);
  hero.addEventListener('pointercancel', letGo);
  hero.addEventListener('pointerup', letGoTouch);
  return {
    clearRect,
    release() { input.held = input.isSettling = false; },
    stop() {
      window.removeEventListener('scroll', clearRect, true);
      hero.removeEventListener('pointerdown', move);
      hero.removeEventListener('pointermove', move);
      hero.removeEventListener('pointerleave', letGo);
      hero.removeEventListener('pointercancel', letGo);
      hero.removeEventListener('pointerup', letGoTouch);
    },
  };
}

/** Moves the frame's pointer and tilt shift; `dt` is ms since the last draw. */
export function steerPointer(f, input, tilt, touch, dt) {
  const pace = dt / (1000 / 60);
  const shiftEase = 1 - 0.94 ** pace;
  const isSteered = input.held || input.isSettling;
  const isRolling = !isSteered && tilt.active;
  let strength = Number(isSteered || isRolling);
  input.x ??= f.width / 2;
  input.y ??= f.height / 2;
  if (isRolling) {
    roll(input, tilt, f, dt);
  } else {
    if (!isSteered && touch) {
      input.targetX = f.width * (0.55 + 0.33 * Math.sin(f.time * 0.31));
      input.targetY = f.height * (0.55 + 0.3 * Math.sin(f.time * 0.47 + 1));
      strength = 0.8;
    }
    const positionEase = 1 - 0.88 ** pace;
    input.x += (input.targetX - input.x) * positionEase;
    input.y += (input.targetY - input.y) * positionEase;
    if (Math.hypot(input.targetX - input.x, input.targetY - input.y) < 1) input.isSettling = false;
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
  ball.x = keepInside(x, ball.x, width);
  ball.y = keepInside(y, ball.y, height);
  if (ball.x !== x) ball.speedX *= -BOUNCE;
  if (ball.y !== y) ball.speedY *= -BOUNCE;
}

// The ball stops 10% before an edge. If a finger left it closer, it stays there instead of jumping back.
function keepInside(next, current, size) {
  return Math.max(Math.min(current, size * 0.1), Math.min(Math.max(current, size * 0.9), next));
}
