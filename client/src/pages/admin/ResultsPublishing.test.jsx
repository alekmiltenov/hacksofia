import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeAll, expect, it, vi } from 'vitest';
import { getAdminSettings, updateAdminSettings } from '../../api/adminApi.js';
import { getEventSettings, getSponsors, getTracks } from '../../api/hackathonApi.js';
import LeaderboardCall from '../../components/LeaderboardCall.jsx';
import Nav from '../../components/Nav.jsx';
import { EventContentProvider } from '../../hooks/useEventContent.jsx';
import i18n from '../../i18n/i18n.js';
import { ToastProvider } from '../../ui/Toast.jsx';
import ResultsPublishing from './ResultsPublishing.jsx';

// Publishing changes what the rest of the site shows, without a reload

vi.mock('../../api/client.js', () => ({ USE_MOCK_DATA: false }));
vi.mock('../../api/adminApi.js', () => ({ getAdminSettings: vi.fn(), updateAdminSettings: vi.fn() }));
vi.mock('../../api/hackathonApi.js', () => ({ getEventSettings: vi.fn(), getSponsors: vi.fn(), getTracks: vi.fn() }));
vi.mock('../../hooks/useSession.jsx', () => ({ useSession: () => ({ user: null, team: null }) }));

beforeAll(() => {
  i18n.changeLanguage('en');
  // jsdom has no layout: the nav watches its size for the sliding block
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
});

it('shows the leaderboard links on publish and takes them away on unpublish', async () => {
  let leaderboardPublished = false;
  vi.mocked(getEventSettings).mockImplementation(async () => ({ leaderboardPublished }));
  vi.mocked(getSponsors).mockResolvedValue([]);
  vi.mocked(getTracks).mockResolvedValue([]);
  vi.mocked(getAdminSettings).mockResolvedValue({ leaderboardPublished });
  vi.mocked(updateAdminSettings).mockImplementation(async (body) => {
    ({ leaderboardPublished } = body);
    return { settings: { leaderboardPublished } };
  });
  const user = userEvent.setup();
  render(
    <EventContentProvider>
      <MemoryRouter><ToastProvider><Nav /><ResultsPublishing /><LeaderboardCall /></ToastProvider></MemoryRouter>
    </EventContentProvider>,
  );
  const toggle = async (name) => {
    await user.click(await screen.findByRole('button', { name }));
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name }));
  };
  const navLink = () => screen.queryByRole('link', { name: 'LEADERBOARD' });
  const homeLink = () => screen.queryByRole('link', { name: 'SEE THE LEADERBOARD →' });
  expect(navLink()).not.toBeInTheDocument();

  await toggle('PUBLISH');
  await waitFor(() => expect(navLink()).toBeInTheDocument());
  expect(homeLink()).toBeInTheDocument();

  await toggle('UNPUBLISH');
  await waitFor(() => expect(navLink()).not.toBeInTheDocument());
  expect(homeLink()).not.toBeInTheDocument();
});
