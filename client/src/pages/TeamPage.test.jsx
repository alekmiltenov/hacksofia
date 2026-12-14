import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { ApiError } from '../api/client.js';
import { getMe, getTeam, requestToJoin } from '../api/hackathonApi.js';
import { SessionProvider } from '../hooks/useSession.jsx';
import i18n from '../i18n/i18n.js';
import TeamPage from './TeamPage.jsx';

vi.mock('../api/hackathonApi.js', () => ({
  cancelJoinRequest: vi.fn(),
  getMe: vi.fn(),
  getTeam: vi.fn(),
  requestToJoin: vi.fn(),
  signOut: vi.fn(),
}));

const SIGNED_OUT = { user: null, team: null, joinRequests: [], invitations: [] };
const SIGNED_IN = { ...SIGNED_OUT, user: { id: 'u1', name: 'Ana', isProfileComplete: true } };
const TEAM = {
  id: 't1',
  name: 'Rakia',
  track: null,
  pitch: '',
  stack: [],
  members: [{ id: 'u9', name: 'Bo Ivanov', role: 'backend', isLeader: true }],
  openRoles: [],
  size: 3,
};

function renderPage() {
  render(
    <SessionProvider>
      <MemoryRouter initialEntries={['/teams/t1']}>
        <Routes>
          <Route path="/teams/:teamId" element={<TeamPage />} />
        </Routes>
      </MemoryRouter>
    </SessionProvider>,
  );
}

beforeAll(() => i18n.changeLanguage('en'));

beforeEach(() => {
  vi.mocked(getMe).mockReset().mockResolvedValue(SIGNED_IN);
  vi.mocked(getTeam).mockReset().mockResolvedValue(TEAM);
  vi.mocked(requestToJoin).mockReset();
});

it('loads the team again when a request finds it deleted, and shows that it is gone', async () => {
  vi.mocked(requestToJoin).mockRejectedValue(new ApiError(404, 'not_found', 'gone'));
  renderPage();
  await screen.findByRole('heading', { level: 1, name: 'Rakia' });
  vi.mocked(getTeam).mockRejectedValue(new ApiError(404, 'not_found', 'gone'));

  await userEvent.click(screen.getByRole('button', { name: 'REQUEST TO JOIN →' }));

  expect(await screen.findByRole('heading', { level: 1, name: 'Team not found' })).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'ALL TEAMS →' })).toHaveAttribute('href', '/teams');
  expect(screen.queryByRole('button', { name: /Request to join as/ })).not.toBeInTheDocument();
});

it('offers open spots to someone without a team', async () => {
  renderPage();
  expect(await screen.findAllByRole('button', { name: 'Request to join as ANY ROLE' })).toHaveLength(2);
});

it('only shows open spots to someone with a team, as their request could never work', async () => {
  vi.mocked(getMe).mockResolvedValue({ ...SIGNED_IN, team: { id: 't2', name: 'Mine' } });
  renderPage();
  await screen.findByRole('heading', { level: 1, name: 'Rakia' });

  await waitFor(() => expect(screen.queryByRole('button')).not.toBeInTheDocument()); // once the session has loaded
  expect(screen.getAllByText('WANTED')).toHaveLength(2);
});
