import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { EVENT } from '../config.js';
import { useEventContent } from '../hooks/useEventContent.jsx';
import { useSession } from '../hooks/useSession.jsx';
import { errorMessage } from '../i18n/format.js';
import { isAdmin } from '../pages/admin/AdminGuard.jsx';
import Button from '../ui/Button.jsx';
import IconButton from '../ui/IconButton.jsx';
import { useToast } from '../ui/Toast.jsx';
import { scrollBehavior } from '../utils/seeded.js';
import LanguageSwitch from './LanguageSwitch.jsx';
import Logo from './Logo/Logo.jsx';
import PendingCount from './PendingCount.jsx';
import './Nav.css';

const PHONE_QUERY = '(max-width: 900px)'; // the phone layout in Nav.css

export default function Nav() {
  const [menuOpen, setMenuOpen] = useState(false);
  const { user, team, signOut } = useSession();
  const showToast = useToast();
  const { t } = useTranslation();
  const { leaderboardPublished } = useEventContent();
  const close = () => setMenuOpen(false);
  // MY TEAM / MY BADGE only appear once signed in; before that REGISTER is the way in
  const links = [
    { to: '/', label: t('nav.home'), end: true },
    { to: '/teams', label: t('nav.teams') },
    { to: '/mentors', label: t('nav.mentors') },
    ...(leaderboardPublished ? [{ to: '/leaderboard', label: t('nav.leaderboard') }] : []),
    ...(team ? [{ to: `/teams/${team.id}`, label: t('nav.myTeam') }] : []),
    ...(user ? [{ to: `/hackers/${user.id}`, label: t('nav.myBadge') }] : []),
    ...(isAdmin(user) ? [{ to: '/admin', label: t('nav.admin') }] : []),
  ];
  const account = user
    ? { to: '/account', label: user.name || t('nav.account') }
    : { to: '/#register', label: t('nav.register') };

  const signOutAndClose = () => {
    close();
    signOut().catch((caught) => showToast(errorMessage(caught.code), { tone: 'error' }));
  };

  const location = useLocation();
  const { headerRef, scrolledRef } = useScrolledHeader();
  const { linksRef, indicator, ghost, onHover, onLeave } = useSlidingIndicator(location.pathname, links.length);
  const sheetRef = useRef(null);
  const { menuButtonRef, isCompact } = useCompactBar(linksRef, sheetRef, links.length);

  // Keep focus in the bar when the control it was on is hidden by the swap. When the links take the menu's place,
  // also close the menu so it doesn't reopen by itself the next time the bar is compact.
  useLayoutEffect(() => {
    const focused = document.activeElement;
    if (isCompact) {
      if (linksRef.current.contains(focused)) menuButtonRef.current.focus();
      return;
    }
    if (focused === menuButtonRef.current || sheetRef.current?.contains(focused)) linksRef.current.querySelector('a').focus();
    setMenuOpen(false);
  }, [isCompact, menuButtonRef, linksRef]);

  const closeOnEscape = (e) => {
    if (e.key !== 'Escape' || !menuOpen) return;
    close();
    menuButtonRef.current.focus();
  };

  // Clicking where you already are changes nothing in the URL, so the router does nothing: scroll ourselves.
  const sameSpot = (to) => (e) => {
    close();
    const [path, hash = ''] = to.split('#');
    if (path !== location.pathname || `#${hash}` !== (location.hash || '#')) return;
    e.preventDefault();
    if (hash) document.getElementById(hash)?.scrollIntoView({ behavior: scrollBehavior() });
    else window.scrollTo({ top: 0, behavior: scrollBehavior() });
  };

  return (
    <header
      ref={headerRef}
      onKeyDown={closeOnEscape}
      className={`nav${menuOpen ? ' nav--open' : ''}${isCompact ? ' nav--compact' : ''}${scrolledRef.current ? ' nav--scrolled' : ''}`}
    >
      <div className="nav__bar container">
        <Link to="/" className="nav__logo" onClick={sameSpot('/')}>
          <Logo variant="lineSmall" className="nav__logo-svg" label={EVENT.name} />
        </Link>

        <nav ref={linksRef} className="nav__links font-mono" aria-label={t('nav.main')} onMouseLeave={onLeave}>
          {/* a dotted block follows the pointer; the solid block slides (and stretches) to the page you're on */}
          <span className="nav__ghost" style={ghost} aria-hidden="true" />
          {/* full-width copies of the labels in solid yellow, clipped to the active link: text stays readable mid-slide */}
          <span className="nav__indicator nav__indicator--shadow" style={indicator} aria-hidden="true" />
          <span className="nav__indicator" style={indicator} aria-hidden="true">
            {links.map((link) => <span key={link.to} className="nav__link nav__link--copy">{link.label}</span>)}
          </span>
          {links.map((link) => (
            <NavLink
              key={link.to}
              to={link.to}
              end={link.end}
              onMouseEnter={onHover}
              onFocus={onHover}
              onClick={sameSpot(link.to)}
              className={({ isActive }) => `nav__link${isActive ? ' active' : ''}`}
            >
              {link.label}
            </NavLink>
          ))}
        </nav>

        <LanguageSwitch />
        <Button to={account.to} shadow className="nav__register" onClick={sameSpot(account.to)}>
          <span className="nav__register-label">{account.label}</span>
          {user && <PendingCount tone="light" />}
        </Button>
        {user && <Button variant="ghost" size="s" className="nav__sign-out" onClick={signOutAndClose}>{t('nav.signOut')}</Button>}
        <IconButton
          ref={menuButtonRef}
          variant="outline"
          className="nav__menu-button"
          label={t(menuOpen ? 'nav.closeMenu' : 'nav.openMenu')}
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen(!menuOpen)}
        >
          <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path d={menuOpen ? 'M4 4L16 16M16 4L4 16' : 'M2 5H18M2 10H18M2 15H18'} />
          </svg>
        </IconButton>
      </div>

      {menuOpen && (
        <nav ref={sheetRef} className="nav__sheet font-display" aria-label={t('nav.mobile')}>
          {links.map((link) => (
            <NavLink
              key={link.to}
              to={link.to}
              end={link.end}
              className={({ isActive }) => `nav__sheet-link${isActive ? ' active' : ''}`}
              onClick={sameSpot(link.to)}
            >
              {link.label}
            </NavLink>
          ))}
          {user && <Button variant="ghost" className="nav__sheet-sign-out" onClick={signOutAndClose}>{t('nav.signOut')}</Button>}
          <LanguageSwitch />
        </nav>
      )}
    </header>
  );
}

/**
 * Positions for the nav's two blocks: the solid one under the active link and the dotted one under the hovered link.
 * The solid block moves its leading edge first and its trailing edge a beat later, so it stretches as it travels.
 */
function useSlidingIndicator(pathname, count) {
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

/**
 * Whether the bar shows the menu button instead of the links: always on phones, where Nav.css hides the links, and
 * on wider screens when the links don't fit next to the logo and the account controls (#226).
 */
function useCompactBar(linksRef, sheetRef, count) {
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
    // Crossing the phone width, the stylesheet at once hides the focused link, or the menu's language switch and
    // SIGN OUT, and the browser drops focus before React's next render (#269). So move focus off those menu controls
    // to the menu button now, as the bar can stay compact, and swap now so Nav can move it off a hidden link.
    const phone = window.matchMedia?.(PHONE_QUERY);
    const swapNow = () => {
      const focused = document.activeElement;
      if (sheetRef.current?.contains(focused) && !focused.matches('a')) menuButtonRef.current.focus();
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
  }, [linksRef, sheetRef, count, i18n.language]);

  return { menuButtonRef, isCompact };
}

/** Toggle `.nav--scrolled` directly on the header when scrollY leaves 0 so scrolling never re-renders React. */
function useScrolledHeader() {
  const headerRef = useRef(null);
  const scrolledRef = useRef(false);

  useEffect(() => {
    const header = headerRef.current;
    if (!header) return undefined;
    const sync = () => {
      const next = window.scrollY > 0;
      if (next === scrolledRef.current) return;
      scrolledRef.current = next;
      header.classList.toggle('nav--scrolled', next);
    };
    sync();
    window.addEventListener('scroll', sync, { passive: true });
    return () => window.removeEventListener('scroll', sync);
  }, []);

  return { headerRef, scrolledRef };
}
