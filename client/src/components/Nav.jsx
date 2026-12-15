import { useEffect, useLayoutEffect, useRef, useState } from 'react';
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
import { scrollBehavior } from '../utils/motion.js';
import LanguageSwitch from './LanguageSwitch.jsx';
import Logo from './Logo/Logo.jsx';
import PendingCount from './PendingCount.jsx';
import { useCompactBar } from './useCompactBar.js';
import { useSlidingIndicator } from './useSlidingIndicator.js';
import './Nav.css';

export default function Nav() {
  const [menuOpen, setMenuOpen] = useState(false);
  const { user, team, signOut } = useSession();
  const showToast = useToast();
  const { t } = useTranslation();
  const { leaderboardPublished, signUp } = useEventContent();
  const close = () => setMenuOpen(false);
  // MY TEAM / MY BADGE only appear once signed in; before that SIGN UP is the way in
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
    : { to: '/#register', label: signUp.isOpen ? t('nav.register') : t('account.signIn') };

  const signOutAndClose = () => {
    close();
    signOut().catch((caught) => showToast(errorMessage(caught.code), { tone: 'error' }));
  };

  const location = useLocation();
  const { headerRef, scrolledRef } = useScrolledHeader();
  const { linksRef, indicator, ghost, onHover, onLeave } = useSlidingIndicator(location.pathname, links.length);
  const sheetRef = useRef(null);
  const { menuButtonRef, isCompact } = useCompactBar(linksRef, links.length);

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

  // Closes the menu on a click in it before LeaveGuard can stop the click: if the visitor stays, the menu must not
  // be left open over the page.
  useEffect(() => {
    if (!menuOpen) return undefined;
    const closeOnLink = (e) => {
      if (e.target.closest?.('.nav__sheet a')) close();
    };
    document.addEventListener('click', closeOnLink, true);
    return () => document.removeEventListener('click', closeOnLink, true);
  }, [menuOpen]);

  // Clicking the page you're on changes nothing in the URL, so the router does nothing: scroll to the top ourselves.
  // Links to a section do get a new location.key, and Layout scrolls to the section on that.
  const sameSpot = (to) => (e) => {
    if (to !== location.pathname || location.hash) return;
    e.preventDefault();
    window.scrollTo({ top: 0, behavior: scrollBehavior() });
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
