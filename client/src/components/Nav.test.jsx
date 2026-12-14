import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useEventContent } from '../hooks/useEventContent.jsx';
import { useSession } from '../hooks/useSession.jsx';
import i18n from '../i18n/i18n.js';
import { ToastProvider } from '../ui/Toast.jsx';
import Nav from './Nav.jsx';

vi.mock('../hooks/useEventContent.jsx', () => ({ useEventContent: vi.fn() }));
vi.mock('../hooks/useSession.jsx', () => ({ useSession: vi.fn() }));

// jsdom has no layout: the test sets how wide the links are and tells the observers the size changed.
let observers = [];
let linksWidth = { scroll: 0, client: 0 };

const renderNav = () => render(<ToastProvider><MemoryRouter><Nav /></MemoryRouter></ToastProvider>);
const mainNav = () => screen.getByRole('navigation', { name: i18n.t('nav.main') });
const menuButton = () => screen.getByRole('button', { name: i18n.t('nav.openMenu') });

function resizeLinks(scroll, client) {
  linksWidth = { scroll, client };
  act(() => observers.forEach((callback) => callback()));
}

describe('Nav', () => {
  beforeEach(() => {
    observers = [];
    linksWidth = { scroll: 0, client: 0 };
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
    useEventContent.mockReturnValue({ leaderboardPublished: false });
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

  it('links to the leaderboard only once it is published', () => {
    const { unmount } = renderNav();
    expect(within(mainNav()).queryByRole('link', { name: i18n.t('nav.leaderboard') })).toBeNull();
    unmount();

    useEventContent.mockReturnValue({ leaderboardPublished: true });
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
