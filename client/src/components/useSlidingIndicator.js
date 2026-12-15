import { useLayoutEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

/**
 * Positions for the nav's two blocks: the solid one under the active link and the dotted one under the hovered link.
 * The solid block moves its leading edge first and its trailing edge a beat later, so it stretches as it travels.
 */
export function useSlidingIndicator(pathname, count) {
  const { i18n } = useTranslation(); // the labels change width with the language
  const linksRef = useRef(null);
  const last = useRef(null); // { left, right } of the active block
  const [indicator, setIndicator] = useState({ opacity: 0 });
  const [ghost, setGhost] = useState({ opacity: 0 });

  const edges = (el) => {
    const box = linksRef.current;
    return { left: el.offsetLeft, right: box.clientWidth - el.offsetLeft - el.offsetWidth };
  };

  useLayoutEffect(() => {
    const box = linksRef.current;
    if (!box) return undefined;
    const place = (animate) => {
      // the most specific match wins (on your own team page both TEAMS and MY TEAM match)
      const matches = [...box.querySelectorAll(':scope > a.nav__link.active')];
      const active = matches.sort((a, b) => b.getAttribute('href').length - a.getAttribute('href').length)[0];
      if (!active) {
        setIndicator((s) => ({ ...s, opacity: 0 }));
        last.current = null;
        return;
      }
      const next = edges(active);
      const prev = last.current;
      const goingRight = prev && next.left > prev.left;
      const fast = '0.26s';
      const slow = '0.46s';
      setIndicator({
        '--l': `${next.left}px`,
        '--r': `${next.right}px`,
        opacity: 1,
        '--t-left': !animate || !prev ? '0s' : goingRight ? slow : fast,
        '--t-right': !animate || !prev ? '0s' : goingRight ? fast : slow,
      });
      last.current = next;
    };
    place(true);
    // keep it lined up when the layout changes (fonts arriving, window resizing)
    const ro = new ResizeObserver(() => place(false));
    ro.observe(box);
    let isDisposed = false; // the fonts can arrive after the nav is gone
    document.fonts?.ready.then(() => !isDisposed && place(false));
    return () => {
      isDisposed = true;
      ro.disconnect();
    };
  }, [pathname, count, i18n.language]);

  const onHover = (e) => {
    if (!linksRef.current) return;
    const { left, right } = edges(e.currentTarget);
    setGhost({ left: `${left}px`, right: `${right}px`, opacity: 0.5 }); // soft, so the label stays readable over it
  };
  const onLeave = () => setGhost((s) => ({ ...s, opacity: 0 }));

  return { linksRef, indicator, ghost, onHover, onLeave };
}
