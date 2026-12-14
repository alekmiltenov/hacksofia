// Where the hero's swollen spot is: the mouse or finger, else the phone tilt, else (touch screens) a slow wander.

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

/** Eases the frame's pointer and tilt shift towards their targets; `dt` is ms since the last draw. */
export function steerPointer(f, input, tilt, touch, dt) {
  let strength = Number(input.held);
  if (!input.held && tilt.active) {
    input.targetX = f.width * (0.5 + tilt.x * 0.42);
    input.targetY = f.height * (0.5 + tilt.y * 0.4);
    strength = 1;
  } else if (!input.held && touch) {
    input.targetX = f.width * (0.55 + 0.33 * Math.sin(f.time * 0.31));
    input.targetY = f.height * (0.55 + 0.3 * Math.sin(f.time * 0.47 + 1));
    strength = 0.8;
  }
  const pace = dt / (1000 / 60);
  const positionEase = 1 - 0.88 ** pace;
  const shiftEase = 1 - 0.94 ** pace;
  input.x += (input.targetX - input.x) * positionEase;
  input.y += (input.targetY - input.y) * positionEase;
  f.pointer.x = input.x;
  f.pointer.y = input.y;
  f.pointer.strength += (strength - f.pointer.strength) * (1 - 0.95 ** pace);
  f.shift.x += ((tilt.active ? tilt.x * 6 : 0) - f.shift.x) * shiftEase;
  f.shift.y += ((tilt.active ? tilt.y * 4 : 0) - f.shift.y) * shiftEase;
}
