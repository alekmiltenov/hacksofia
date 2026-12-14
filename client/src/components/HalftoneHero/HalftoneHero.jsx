import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { EVENT, HERO } from '../../config.js';
import { useTheme } from '../../hooks/useTheme.jsx';
import { useDeviceTilt, useTiltPermission } from '../../hooks/useDeviceTilt.js';
import { useEventContent } from '../../hooks/useEventContent.jsx';
import { localized } from '../../i18n/format.js';
import { prefersReducedMotion } from '../../utils/seeded.js';
import { heroColours, isAnimated, isMono } from '../../utils/theme.js';
import Button from '../../ui/Button.jsx';
import Logo from '../Logo/Logo.jsx';
import { DOT_GRID } from './dotGrid.js';
import { useHeroAnimation } from './useHeroAnimation.js';
import './HalftoneHero.css';

// The live halftone banner: dots sway, swell under the cursor / finger / phone tilt,
// and every few seconds the hero flashes and swaps ink and paper colours.
// `grid` is the dot picture (default: dotGrid.js, NDK). Other editions pass their own, e.g. dotGrid.nevsky.js.
export default function HalftoneHero({ onRegisterClick, grid = DOT_GRID }) {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const { dates, venue } = useEventContent();
  const [inverted, setInverted] = useState(false);
  const [glitching, setGlitching] = useState(false);

  const heroRef = useRef(null);
  const canvasRef = useRef(null);
  const fallbackRef = useRef(null);
  const titleRef = useRef(null);
  const titleCanvasRef = useRef(null);
  const taglineRef = useRef(null);
  const visible = useHeroVisibility(heroRef);
  const reduced = prefersReducedMotion();
  const tilt = useDeviceTilt(visible && !reduced);
  const tiltPermission = useTiltPermission(); // iPhone: needs a tap before tilt works

  const canFlash = !isMono(theme) && !theme.banner && !reduced;
  const showInverted = canFlash && visible && inverted;
  const colours = useMemo(() => heroColours(theme, showInverted), [theme, showInverted]);

  // Values the animation loop reads every frame without re-rendering React.
  const live = useRef({});
  live.current.dots = colours.dots;
  live.current.flow = isAnimated(theme);
  live.current.titleInk = colours.text;

  useHeroAnimation({ heroRef, canvasRef, fallbackRef, titleRef, titleCanvasRef, taglineRef, tilt, live, grid, visible, colours });
  useFlashCycle({ live, setInverted, setGlitching, enabled: canFlash && visible });

  return (
    <section
      ref={heroRef}
      className={`hero${visible ? '' : ' hero--paused'}${glitching && visible && canFlash ? ' hero--glitch' : ''}`}
      style={{ '--hero-bg': colours.background, '--hero-paper': colours.paper, '--hero-ink': colours.text, '--hero-outline': colours.outline }}
      aria-label={t('hero.label', { name: EVENT.name, hours: EVENT.durationHours, city: localized(EVENT.venue, 'city') })}
    >
      <canvas ref={canvasRef} className="hero__canvas" aria-hidden="true" />
      <canvas ref={fallbackRef} className="hero__canvas" aria-hidden="true" hidden />
      <div className="hero__heading">
        <h1 ref={titleRef} className="hero__title font-display">
          <span className="visually-hidden">{EVENT.name}</span>
          <Logo variant="stack" className="hero__logo" />
          <canvas ref={titleCanvasRef} className="hero__title-canvas" aria-hidden="true" />
        </h1>
        {/* one line on desktop, two real lines on phones (the dot mask follows real line breaks) */}
        <span ref={taglineRef} className="hero__tagline font-mono">
          <span>{t('hero.tagline', { hours: EVENT.durationHours })}</span>
          <span className="hero__tagline-dot"> · </span>
          <span>{dates}</span>
        </span>
      </div>
      <div className="hero__footer">
        <Button variant="outline" size="l" shadow className="hero__cta" onClick={onRegisterClick}>{t('hero.register')}</Button>
        {tiltPermission.needed && !reduced && (
          <Button variant="outline" size="s" className="hero__tilt" onClick={tiltPermission.request}>{t('hero.tilt')}</Button>
        )}
        <span className="hero__location font-mono">
          {[venue.line.toUpperCase(), venue.coordinates].filter(Boolean).join(' · ')}
        </span>
      </div>
    </section>
  );
}

function useHeroVisibility(heroRef) {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const hero = heroRef.current;
    let inView = false;
    const sync = () => setVisible(inView && !document.hidden);
    const checkView = () => {
      const rect = hero.getBoundingClientRect();
      inView = rect.bottom > 0 && rect.top < window.innerHeight;
      sync();
    };
    const observer = typeof IntersectionObserver === 'function' ? new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      sync();
    }) : null;
    observer?.observe(hero);
    if (!observer) {
      window.addEventListener('scroll', checkView, { passive: true });
      window.addEventListener('resize', checkView);
      checkView();
    }
    const onVisibility = observer ? sync : checkView;
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      observer?.disconnect();
      window.removeEventListener('scroll', checkView);
      window.removeEventListener('resize', checkView);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [heroRef]);
  return visible;
}

function useFlashCycle({ live, setInverted, setGlitching, enabled }) {
  useEffect(() => {
    setInverted(false);
    setGlitching(false);
    live.current.flashedAt = undefined;
    if (!enabled) return undefined;

    let startTimer, swapTimer, endTimer;
    const flash = () => {
      if (document.hidden) return;
      live.current.flashedAt = performance.now();
      setGlitching(true);
      swapTimer = setTimeout(() => setInverted((current) => !current), 70);
      endTimer = setTimeout(() => setGlitching(false), 240);
    };
    const cycle = () => {
      flash();
      startTimer = setTimeout(() => {
        flash();
        startTimer = setTimeout(cycle, HERO.flashEverySeconds * 1000 - HERO.invertedForMs);
      }, HERO.invertedForMs);
    };
    startTimer = setTimeout(cycle, HERO.flashEverySeconds * 1000);
    return () => {
      clearTimeout(startTimer);
      clearTimeout(swapTimer);
      clearTimeout(endTimer);
    };
  }, [live, setInverted, setGlitching, enabled]);
}
