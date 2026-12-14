import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useSession } from '../hooks/useSession.jsx';
import i18n from '../i18n/i18n.js';
import { ToastProvider } from '../ui/Toast.jsx';
import Nav from './Nav.jsx';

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
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('links to the mentors page in the bar and in the menu', async () => {
    const user = userEvent.setup();
    renderNav();
    expect(within(mainNav()).getByRole('link', { name: i18n.t('nav.mentors') })).toHaveAttribute('href', '/mentors');

    await user.click(menuButton());
    const menu = screen.getByRole('navigation', { name: i18n.t('nav.mobile') });
    expect(within(menu).getByRole('link', { name: i18n.t('nav.mentors') })).toHaveAttribute('href', '/mentors');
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
});
