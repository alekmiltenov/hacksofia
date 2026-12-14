// Adaptive quality for the hero. Level 0 = full pixel ratio, 1 = pixel ratio 1,
// 2 = also at most ~30 fps and, on the 2D canvas, fewer and bigger dots.
const SLOW_FRAME_MS = 40; // above iOS Low Power Mode's 33 ms, so a phone running at 30 Hz isn't "slow"
const SLOW_DRAW_MS = 12;
const FAST_DRAW_MS = 8;
const STEP_DOWN_AFTER_MS = 350;
const FIRST_STEP_UP_AFTER_MS = 6000;

export function createQuality(cap) {
  let slowMs = 0;
  let fastMs = 0;
  let stepUpAfterMs = FIRST_STEP_UP_AFTER_MS;
  const quality = {
    cap,
    level: 0,
    resetSamples() { slowMs = fastMs = 0; },
    /** Takes one frame's timings; returns true when the level changed (the canvases need resizing). */
    sample(frameMs, drawMs) {
      if (frameMs > 500) { quality.resetSamples(); return false; } // the tab was paused, not slow
      const isSlow = frameMs > SLOW_FRAME_MS || drawMs > SLOW_DRAW_MS;
      slowMs = isSlow ? slowMs + frameMs : Math.max(0, slowMs - frameMs);
      fastMs = !isSlow && drawMs < FAST_DRAW_MS ? fastMs + frameMs : 0;
      // Steps down after 0.35 s of slow frames, but back up only after a long fast stretch that doubles
      // with every step up (6 s, 12 s, 24 s...): a device too slow for one level settles instead of flipping.
      if (slowMs > STEP_DOWN_AFTER_MS && quality.level < 2) {
        quality.level += 1;
      } else if (fastMs > stepUpAfterMs && quality.level > 0) {
        quality.level -= 1;
        stepUpAfterMs *= 2;
      } else {
        return false;
      }
      quality.resetSamples();
      return true;
    },
  };
  return quality;
}
