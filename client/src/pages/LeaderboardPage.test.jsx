import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { toLeaderboard } from '../api/adapters.js';
import { ApiError } from '../api/client.js';
import { getLeaderboard } from '../api/hackathonApi.js';
import i18n from '../i18n/i18n.js';
import LeaderboardPage from './LeaderboardPage.jsx';

vi.mock('../api/hackathonApi.js', () => ({ getLeaderboard: vi.fn() }));

const renderPage = () => render(<MemoryRouter><LeaderboardPage /></MemoryRouter>);

beforeAll(() => i18n.changeLanguage('en'));
// Braces: a function returned from beforeEach runs after the test, and mockReset returns the mock
beforeEach(() => {
  vi.mocked(getLeaderboard).mockReset();
});

it('says the results are coming while they’re unpublished', async () => {
  vi.mocked(getLeaderboard).mockResolvedValue(toLeaderboard({ published: false }));
  renderPage();

  expect(await screen.findByText('Results coming soon')).toBeInTheDocument();
  expect(screen.queryByRole('listitem')).not.toBeInTheDocument();
});

it('shows places, awards and notes in order, with team names linking to their pages', async () => {
  vi.mocked(getLeaderboard).mockResolvedValue(toLeaderboard({
    published: true,
    results: [
      {
        id: 'r1', teamId: 'a', place: 1, awardBg: 'Голямата награда', awardEn: 'Grand prize', note: '92 points', order: 1,
        team: { id: 'a', name: 'Arrays', projectTitle: 'Tram radar', repoUrl: null },
      },
      {
        id: 'r2', teamId: 'b', place: null, awardBg: 'Дизайн', awardEn: null, note: null, order: 2,
        team: { id: 'b', name: 'Bytes', projectTitle: null, repoUrl: null },
      },
    ],
  }));
  renderPage();

  const [first, second] = await screen.findAllByRole('listitem');
  expect(within(first).getByRole('link', { name: 'Arrays' })).toHaveAttribute('href', '/teams/a');
  expect(first).toHaveTextContent('Place 1');
  expect(first).toHaveTextContent('Grand prize');
  expect(first).toHaveTextContent('Tram radar');
  expect(first).toHaveTextContent('92 points');
  expect(within(second).getByRole('link', { name: 'Bytes' })).toHaveAttribute('href', '/teams/b');
  expect(second).toHaveTextContent('Дизайн');
  expect(within(second).getByText('Дизайн')).toHaveAttribute('lang', 'bg'); // no English award: the Bulgarian one is marked
  expect(within(first).getByText('Grand prize')).not.toHaveAttribute('lang');
  expect(second).not.toHaveTextContent('Place');
});

it('says there are no results yet when an empty leaderboard is published', async () => {
  vi.mocked(getLeaderboard).mockResolvedValue(toLeaderboard({ published: true, results: [] }));
  renderPage();

  expect(await screen.findByText('No results yet')).toBeInTheDocument();
  expect(screen.queryByText('Results coming soon')).not.toBeInTheDocument();
});

it('falls back to the English award on a Bulgarian page', async () => {
  vi.mocked(getLeaderboard).mockResolvedValue(
    toLeaderboard({
      published: true,
      results: [{ id: 'r1', teamId: 'a', place: 1, awardBg: null, awardEn: 'Best design', note: null, order: 1, team: { name: 'Alpha', projectTitle: null } }],
    }),
  );
  await i18n.changeLanguage('bg');
  try {
    renderPage();
    expect(await screen.findByText('Best design')).toBeInTheDocument();
  } finally {
    await i18n.changeLanguage('en');
  }
});

it('explains a failed load', async () => {
  vi.mocked(getLeaderboard).mockRejectedValue(new ApiError(500, 'internal_error', 'boom'));
  renderPage();

  expect(await screen.findByRole('alert')).toHaveTextContent('Something went wrong on our side');
});

it('loads the results again on TRY AGAIN', async () => {
  vi.mocked(getLeaderboard).mockRejectedValueOnce(new TypeError('offline')).mockResolvedValue(toLeaderboard({ published: false }));
  renderPage();

  await userEvent.click(within(await screen.findByRole('alert')).getByRole('button', { name: 'TRY AGAIN' }));

  expect(await screen.findByText('Results coming soon')).toBeInTheDocument();
  expect(getLeaderboard).toHaveBeenCalledTimes(2);
});
