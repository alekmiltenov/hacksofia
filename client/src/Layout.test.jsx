import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, Link, RouterProvider } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import Layout from './Layout.jsx';
import i18n from './i18n/i18n.js';

vi.mock('./components/Banner.jsx', () => ({ default: () => null }));
vi.mock('./components/Nav.jsx', () => ({ default: () => null }));
vi.mock('./components/Footer.jsx', () => ({ default: () => null }));
vi.mock('./components/ShownAccount.jsx', () => ({ default: () => null }));
vi.mock('./components/ThemePicker.jsx', () => ({ default: () => null }));

const Home = () => (
  <>
    <Link to="/#register">Sign up</Link>
    <Link to="/bg#register">Sign up in Bulgarian</Link>
    <div id="register" />
  </>
);
const Teams = () => (
  <>
    <Link to="/teams?tab=people">People</Link>
    <Link to="/teams?tab=teams">Teams</Link>
  </>
);

beforeEach(() => {
  window.scrollTo = vi.fn();
  Element.prototype.scrollIntoView = vi.fn(); // jsdom has no scrolling
  // jsdom has no layout: the observer reports once right away, as the browser's does
  vi.stubGlobal('ResizeObserver', class {
    constructor(callback) { this.callback = callback; }
    observe() { this.callback(); }
    disconnect() {}
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  i18n.changeLanguage('en');
});

function renderAt(path) {
  const routes = [{ element: <Layout />, children: [{ path: 'bg?', element: <Home /> }, { path: '/teams', element: <Teams /> }] }];
  render(<RouterProvider router={createMemoryRouter(routes, { initialEntries: [path] })} />);
}

it('scrolls to the sign-up section every time its link is pressed, not just the first', async () => {
  renderAt('/');
  await userEvent.click(screen.getByRole('link', { name: 'Sign up' }));
  await userEvent.click(screen.getByRole('link', { name: 'Sign up' }));

  expect(Element.prototype.scrollIntoView).toHaveBeenCalledTimes(2);
});

it('stays where it is when only the query changes, like switching tabs on the teams page', async () => {
  renderAt('/teams?tab=people');
  window.scrollTo.mockClear();
  await userEvent.click(screen.getByRole('link', { name: 'Teams' }));

  expect(window.scrollTo).not.toHaveBeenCalled();
});

it('shows /bg in Bulgarian, also when the visitor chose English before', () => {
  renderAt('/bg');

  expect(i18n.language).toBe('bg');
});

it('keeps the place when the address changes between / and /bg', async () => {
  renderAt('/#register');
  Element.prototype.scrollIntoView.mockClear();
  window.scrollTo.mockClear();
  await userEvent.click(screen.getByRole('link', { name: 'Sign up in Bulgarian' }));

  expect(Element.prototype.scrollIntoView).not.toHaveBeenCalled();
  expect(window.scrollTo).not.toHaveBeenCalled();
});
