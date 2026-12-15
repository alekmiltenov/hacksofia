import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeAll, expect, it, vi } from 'vitest';
import { useEventContent } from '../hooks/useEventContent.jsx';
import i18n from '../i18n/i18n.js';
import { ToastProvider } from '../ui/Toast.jsx';
import LeaderboardCall from './LeaderboardCall.jsx';
import Nav from './Nav.jsx';

// The ways to the leaderboard: the home page call and the nav link

vi.mock('../hooks/useEventContent.jsx', () => ({ useEventContent: vi.fn() }));
vi.mock('../hooks/useSession.jsx', () => ({ useSession: () => ({ user: null, team: null }) }));

const renderLinks = (leaderboardPublished) => {
  vi.mocked(useEventContent).mockReturnValue({ leaderboardPublished, signUp: { isOpen: true } });
  render(<MemoryRouter><ToastProvider><Nav /><LeaderboardCall /></ToastProvider></MemoryRouter>);
};

beforeAll(() => {
  i18n.changeLanguage('en');
  // jsdom has no layout: the nav watches its size for the sliding block
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
});

it('links to the leaderboard from the home page and the nav once it’s published', () => {
  renderLinks(true);

  expect(screen.getByRole('link', { name: 'SEE THE LEADERBOARD →' })).toHaveAttribute('href', '/leaderboard');
  expect(screen.getByRole('link', { name: 'LEADERBOARD' })).toHaveAttribute('href', '/leaderboard');
});

it('has neither while it’s unpublished', () => {
  renderLinks(false);

  expect(screen.queryByRole('link', { name: /leaderboard/i })).not.toBeInTheDocument();
  expect(screen.queryByText('THE RESULTS ARE IN')).not.toBeInTheDocument();
});
