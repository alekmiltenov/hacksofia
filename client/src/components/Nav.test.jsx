import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useEventContent } from '../hooks/useEventContent.jsx';
import { useSession } from '../hooks/useSession.jsx';
import i18n from '../i18n/i18n.js';
import { ToastProvider } from '../ui/Toast.jsx';
import LeaveGuard from './LeaveGuard.jsx';
import Nav from './Nav.jsx';

vi.mock('../hooks/useEventContent.jsx', () => ({ useEventContent: vi.fn() }));
vi.mock('../hooks/useSession.jsx', () => ({ useSession: vi.fn() }));

// jsdom has no layout: the test sets how wide the links are and tells the observers the size changed.
let observers = [];
let linksWidth = { scroll: 0, client: 0 };
// Nor a stylesheet: below 900px Nav.css hides the links, and the phone query tells whoever listens
let isPhone = false;
let phoneListeners = [];

const renderNav = (address = '/') => render(<ToastProvider><MemoryRouter initialEntries={[address]}><Nav /></MemoryRouter></ToastProvider>);
const mainNav = () => screen.getByRole('navigation', { name: i18n.t('nav.main') });
const menuButton = () => screen.getByRole('button', { name: i18n.t('nav.openMenu') });

function resizeLinks(scroll, client) {
  linksWidth = { scroll, client };
  act(() => observers.forEach((callback) => callback()));
}

function hiddenStyle() {
  const { style } = document.createElement('div');
  style.display = 'none';
  return style;
}

// The browser hides the controls the stylesheet hides at once and drops focus from them before the next task,
// so before the observers report the new size.
function crossPhoneWidth(phone) {
  isPhone = phone;
  act(() => phoneListeners.forEach((listener) => listener()));
  const hidden = isPhone
    ? '.nav__links, .nav__bar .language-switch, .nav__sign-out'
    : '.nav__sheet .language-switch, .nav__sheet-sign-out';
  if (document.activeElement.closest(hidden)) document.activeElement.blur();
  act(() => observers.forEach((callback) => callback()));
}

describe('Nav', () => {
  beforeEach(() => {
    observers = [];
    linksWidth = { scroll: 0, client: 0 };
    isPhone = false;
    phoneListeners = [];
    vi.stubGlobal('matchMedia', () => ({
      addEventListener: (type, listener) => phoneListeners.push(listener),
      removeEventListener: () => {},
    }));
    const { getComputedStyle } = window;
    vi.spyOn(window, 'getComputedStyle').mockImplementation((el) =>
      isPhone && el.classList.contains('nav__links') ? hiddenStyle() : getComputedStyle(el));
    vi.stubGlobal('ResizeObserver', class {
      constructor(callback) { observers.push(callback); }
      observe() {}
      disconnect() {}
    });
    vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockImplementation(function scrollWidth() {
      return this.classList.contains('nav__links') ? linksWidth.scroll : 0;
    });
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(function clientWidth() {
      return this.classList.contains('nav__links') ? linksWidth.client : 0;
    });
    useSession.mockReturnValue({ user: null, team: null, invitations: [], joinRequests: [], signOut: vi.fn() });
    useEventContent.mockReturnValue({ leaderboardPublished: false, signUp: { isOpen: true } });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('links to the mentors page in the bar and in the menu', () => {
    renderNav();
    expect(within(mainNav()).getByRole('link', { name: i18n.t('nav.mentors') })).toHaveAttribute('href', '/mentors');

    fireEvent.click(menuButton());
    const menu = screen.getByRole('navigation', { name: i18n.t('nav.mobile') });
    expect(within(menu).getByRole('link', { name: i18n.t('nav.mentors') })).toHaveAttribute('href', '/mentors');
  });

  it('offers sign up while sign-ups are open and sign in once they are closed', () => {
    const { unmount } = renderNav();
    expect(screen.getByRole('link', { name: i18n.t('nav.register') })).toHaveAttribute('href', '/#register');
    unmount();

    useEventContent.mockReturnValue({ leaderboardPublished: false, signUp: { isOpen: false } });
    renderNav();
    expect(screen.getByRole('link', { name: i18n.t('account.signIn') })).toHaveAttribute('href', '/#register');
    expect(screen.queryByRole('link', { name: i18n.t('nav.register') })).toBeNull();
  });

  it('closes the menu when the visitor is asked about unsaved changes first', () => {
    render(<ToastProvider><MemoryRouter><Nav /><LeaveGuard isBlocking>Unsaved</LeaveGuard></MemoryRouter></ToastProvider>);
    fireEvent.click(menuButton());

    fireEvent.click(within(screen.getByRole('navigation', { name: i18n.t('nav.mobile') })).getByRole('link', { name: i18n.t('nav.mentors') }));

    expect(screen.getByText('Unsaved')).toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: i18n.t('nav.mobile') })).not.toBeInTheDocument();
  });

  it('keeps the home links on /bg in Bulgarian, and marks HOME as the current page there', async () => {
    await i18n.changeLanguage('bg');
    renderNav('/bg');
    const home = within(mainNav()).getByRole('link', { name: i18n.t('nav.home') });
    expect(home).toHaveAttribute('href', '/bg');
    expect(home).toHaveClass('active');
    expect(screen.getByRole('link', { name: i18n.t('nav.register') })).toHaveAttribute('href', '/bg#register');
    expect(screen.getByRole('link', { name: 'HACKSOFIA' })).toHaveAttribute('href', '/bg');
    await i18n.changeLanguage('en');
  });

  it('links to the home page on /bg from other pages in Bulgarian, but stays on / when the visitor is there', async () => {
    await i18n.changeLanguage('bg');
    const { unmount } = renderNav('/mentors');
    expect(within(mainNav()).getByRole('link', { name: i18n.t('nav.home') })).toHaveAttribute('href', '/bg');
    unmount();

    renderNav('/');
    const home = within(mainNav()).getByRole('link', { name: i18n.t('nav.home') });
    expect(home).toHaveAttribute('href', '/');
    expect(home).toHaveClass('active');
    await i18n.changeLanguage('en');
  });

  it('links to the leaderboard only once it is published', () => {
    const { unmount } = renderNav();
    expect(within(mainNav()).queryByRole('link', { name: i18n.t('nav.leaderboard') })).toBeNull();
    unmount();

    useEventContent.mockReturnValue({ leaderboardPublished: true, signUp: { isOpen: true } });
    renderNav();
    expect(within(mainNav()).getByRole('link', { name: i18n.t('nav.leaderboard') })).toHaveAttribute('href', '/leaderboard');
  });

  it('swaps the links for the menu button while they do not fit, and back once they do', () => {
    renderNav();
    const header = screen.getByRole('banner');
    resizeLinks(600, 600);
    expect(header).not.toHaveClass('nav--compact');

    resizeLinks(601, 600);
    expect(header).toHaveClass('nav--compact');

    // While compact the menu button takes room from the links, so they must fit in their space plus its room
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(function offsetWidth() {
      return this.classList.contains('nav__menu-button') ? 44 : 0;
    });
    resizeLinks(600, 560);
    expect(header).not.toHaveClass('nav--compact');
  });

  it('closes the menu when the links take its place, so it does not reopen when the bar is compact again', () => {
    renderNav();
    const header = screen.getByRole('banner');
    resizeLinks(601, 600);
    fireEvent.click(menuButton());
    screen.getByRole('button', { name: i18n.t('nav.closeMenu') }).focus();

    resizeLinks(600, 600);
    expect(screen.queryByRole('navigation', { name: i18n.t('nav.mobile') })).not.toBeInTheDocument();
    // The menu button is hidden now, so focus moves to the first link
    expect(within(mainNav()).getAllByRole('link')[0]).toHaveFocus();

    resizeLinks(601, 600);
    expect(header).toHaveClass('nav--compact');
    expect(screen.queryByRole('navigation', { name: i18n.t('nav.mobile') })).not.toBeInTheDocument();
    expect(menuButton()).toHaveAttribute('aria-expanded', 'false');
  });

  it('moves focus to the menu button when the link it was on is hidden', () => {
    renderNav();
    resizeLinks(600, 600);
    within(mainNav()).getAllByRole('link')[1].focus();

    resizeLinks(601, 600);
    expect(menuButton()).toHaveFocus();
  });

  it('keeps focus in the bar when the window crosses the phone width', () => {
    renderNav();
    resizeLinks(600, 600);
    within(mainNav()).getAllByRole('link')[1].focus();

    crossPhoneWidth(true);
    expect(menuButton()).toHaveFocus();

    crossPhoneWidth(false);
    expect(within(mainNav()).getAllByRole('link')[0]).toHaveFocus();
  });

  it.each(['nav.signOut', 'language.label'])('moves focus from the bar’s %s to the menu button when the window narrows', (key) => {
    useSession.mockReturnValue({ user: { id: 'u1', name: 'Ana' }, team: null, invitations: [], joinRequests: [], signOut: vi.fn() });
    renderNav();
    const control = key === 'nav.signOut'
      ? screen.getByRole('button', { name: i18n.t(key) })
      : within(screen.getByRole('group', { name: i18n.t(key) })).getByRole('button', { name: 'EN' });
    control.focus();

    crossPhoneWidth(true);
    expect(menuButton()).toHaveFocus();
  });

  it('closes the menu and moves focus to the first link when the window widens with focus in the menu', () => {
    renderNav();
    crossPhoneWidth(true);
    fireEvent.click(menuButton());
    const menu = screen.getByRole('navigation', { name: i18n.t('nav.mobile') });
    within(menu).getByRole('button', { name: 'EN' }).focus();

    crossPhoneWidth(false);
    expect(screen.queryByRole('navigation', { name: i18n.t('nav.mobile') })).not.toBeInTheDocument();
    expect(within(mainNav()).getAllByRole('link')[0]).toHaveFocus();
  });

  it('moves focus to the menu button when the window widens but the links still do not fit', () => {
    renderNav();
    crossPhoneWidth(true);
    fireEvent.click(menuButton());
    const menu = screen.getByRole('navigation', { name: i18n.t('nav.mobile') });
    within(menu).getByRole('button', { name: 'EN' }).focus();
    resizeLinks(601, 600);

    crossPhoneWidth(false);
    expect(menu).toBeInTheDocument();
    expect(screen.getByRole('button', { name: i18n.t('nav.closeMenu') })).toHaveFocus();
  });

  it('closes the menu with Escape and gives focus back to the menu button', () => {
    renderNav();
    crossPhoneWidth(true);
    fireEvent.click(menuButton());
    const menu = screen.getByRole('navigation', { name: i18n.t('nav.mobile') });
    within(menu).getAllByRole('link')[1].focus();

    fireEvent.keyDown(document.activeElement, { key: 'Escape' });
    expect(screen.queryByRole('navigation', { name: i18n.t('nav.mobile') })).not.toBeInTheDocument();
    expect(menuButton()).toHaveFocus();
  });

  it('ignores the fonts arriving after the nav is gone', async () => {
    let fontsLoaded;
    const ready = new Promise((resolve) => { fontsLoaded = resolve; });
    Object.defineProperty(document, 'fonts', { value: { ready }, configurable: true });
    const { unmount } = renderNav();
    unmount();
    fontsLoaded();
    // a callback that still measured would throw here, on the removed menu button and links
    await expect(ready.then(() => undefined)).resolves.toBeUndefined();
    delete document.fonts;
  });
});
