import { useEffect, useState } from 'react';
import { prefersReducedMotion } from '../utils/seeded.js';

const GLYPHS = 'ABCDEFGHJKLMNPQRSTUVWXYZ0123456789#%&@';
const KEEP = /[\s[\]–,·.]/; // characters that never scramble
const STEPS = 20;
const STEP_MS = 38;

// Shows `text`; whenever `play` turns true (or `text` changes while playing) the letters flicker into place.
export default function ScrambleText({ text, play = true, delayMs = 0, as: Tag = 'span', ...props }) {
  const shown = useScrambledText(text, { play, delayMs });
  return <Tag aria-label={text} {...props}>{shown}</Tag>;
}

/** The scramble effect on its own: returns the text as it should look right now (e.g. for SplitFlap tiles). */
export function useScrambledText(text, { play = true, delayMs = 0 } = {}) {
  const [shown, setShown] = useState(() => play && !prefersReducedMotion() ? scrambled(text, 0) : text);

  useEffect(() => {
    if (!play || document.hidden || prefersReducedMotion()) {
      setShown(text);
      return undefined;
    }
    let step = 0;
    let timer = setTimeout(function tick() {
      step++;
      setShown(step >= STEPS ? text : scrambled(text, step / STEPS));
      if (step < STEPS) timer = setTimeout(tick, STEP_MS);
    }, delayMs);
    const onVisibility = () => {
      if (!document.hidden) return;
      clearTimeout(timer);
      setShown(text);
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [text, play, delayMs]);

  return shown;
}

function scrambled(text, progress) {
  return [...text]
    .map((ch, i) => (KEEP.test(ch) || i < text.length * progress ? ch : GLYPHS[Math.floor(Math.random() * GLYPHS.length)]))
    .join('');
}
