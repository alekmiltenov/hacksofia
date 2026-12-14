import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { createHeroLoop } from './heroLoop.js';

// Connects the hero's draw loop (heroLoop.js) to React: starts it, tells it about resizes and visibility, stops it.
export function useHeroAnimation({ heroRef, canvasRef, fallbackRef, titleRef, titleCanvasRef, taglineRef, tilt, live, grid, visible, colours }) {
  const { i18n } = useTranslation();
  const loopRef = useRef(null);
  const isVisible = useRef(visible);
  isVisible.current = visible;

  useEffect(() => {
    const hero = heroRef.current;
    const tagline = taglineRef.current;
    const els = { hero, canvas: canvasRef.current, fallback: fallbackRef.current, titleEl: titleRef.current, titleCanvas: titleCanvasRef.current, tagline };
    const loop = createHeroLoop(els, { tilt, live, grid });
    let isDisposed = false;
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(loop.invalidate) : null;
    ro?.observe(hero);
    if (tagline) ro?.observe(tagline); // the dates in it can arrive after the first draw
    window.addEventListener('resize', loop.invalidate);
    document.fonts?.ready.then(() => { if (!isDisposed) loop.invalidate(); });
    loop.setVisible(isVisible.current);
    loopRef.current = loop;
    return () => {
      isDisposed = true;
      ro?.disconnect();
      window.removeEventListener('resize', loop.invalidate);
      loop.destroy();
      loopRef.current = null;
    };
  }, [heroRef, canvasRef, fallbackRef, titleRef, titleCanvasRef, taglineRef, tilt, live, grid]);

  // A new language means new words to keep the dots off, even if the tagline keeps its size.
  useEffect(() => { loopRef.current?.invalidate(); }, [i18n.language]);

  // `colours` too: with reduced motion the loop stops after one frame, so a theme change has to wake it to redraw.
  useEffect(() => { loopRef.current?.setVisible(visible); }, [visible, colours]);
}
