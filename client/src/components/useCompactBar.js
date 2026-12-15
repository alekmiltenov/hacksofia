import { useLayoutEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { useTranslation } from 'react-i18next';

const PHONE_QUERY = '(max-width: 900px)'; // the phone layout in Nav.css

/**
 * Whether the bar shows the menu button instead of the links: always on phones, where Nav.css hides the links, and
 * on wider screens when the links don't fit next to the logo and the account controls (#226).
 */
export function useCompactBar(linksRef, count) {
  const { i18n } = useTranslation(); // the labels change width with the language
  const menuButtonRef = useRef(null);
  const [isCompact, setIsCompact] = useState(false);

  useLayoutEffect(() => {
    const box = linksRef.current;
    if (!box) return undefined;
    const measure = () => {
      // While compact the links are invisible but still measurable, and the menu button takes its room from them
      const menuButton = menuButtonRef.current;
      const gap = parseFloat(getComputedStyle(box.parentElement).columnGap) || 0;
      const menuRoom = menuButton.offsetWidth ? menuButton.offsetWidth + gap : 0;
      setIsCompact(getComputedStyle(box).display === 'none' || box.scrollWidth > box.clientWidth + menuRoom);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(box);
    // the links themselves too: their text can grow while the bar keeps its width
    box.querySelectorAll(':scope > a').forEach((link) => ro.observe(link));
    // Crossing the phone width, the stylesheet at once hides the focused link, or the language switch and SIGN OUT
    // of the bar or the menu, and the browser drops focus before React's next render (#269). So move focus off those
    // buttons to the menu button now, as the bar can stay compact, and swap now so Nav can move it off a hidden link.
    const phone = window.matchMedia?.(PHONE_QUERY);
    const swapNow = () => {
      if (document.activeElement.matches('.nav button')) menuButtonRef.current.focus();
      flushSync(measure);
    };
    phone?.addEventListener('change', swapNow);
    let isDisposed = false; // the fonts can arrive after the nav is gone
    document.fonts?.ready.then(() => !isDisposed && measure());
    return () => {
      isDisposed = true;
      ro.disconnect();
      phone?.removeEventListener('change', swapNow);
    };
  }, [linksRef, count, i18n.language]);

  return { menuButtonRef, isCompact };
}
