import { StrictMode } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { ApiError } from '../api/client.js';
import { getMe, joinWithInviteLink } from '../api/hackathonApi.js';
import { SessionProvider } from '../hooks/useSession.jsx';
import i18n from '../i18n/i18n.js';
import { takeAfterSignIn } from '../utils/afterSignIn.js';
import JoinPage from './JoinPage.jsx';

vi.mock('../api/hackathonApi.js', () => ({ getMe: vi.fn(), joinWithInviteLink: vi.fn(), signOut: vi.fn() }));

const SIGNED_OUT = { user: null, team: null, joinRequests: [], invitations: [] };
const USER = { id: 'u1', name: 'Ana', email: 'ana@example.com', isProfileComplete: true };
const signedIn = (team = null) => ({ ...SIGNED_OUT, user: USER, team });

function Landed() {
  const { pathname } = useLocation();
  return <p>landed on {pathname}</p>;
}

// StrictMode, as in main.jsx: effects run twice in development, and the link must still be used once
function renderPage() {
  render(
    <StrictMode>
      <SessionProvider>
        <MemoryRouter initialEntries={['/join/tok-1']}>
          <Routes>
            <Route path="/join/:token" element={<JoinPage />} />
            <Route path="*" element={<Landed />} />
          </Routes>
        </MemoryRouter>
      </SessionProvider>
    </StrictMode>,
  );
}

beforeAll(() => i18n.changeLanguage('en'));

beforeEach(() => {
  vi.mocked(getMe).mockReset().mockResolvedValue(signedIn());
  vi.mocked(joinWithInviteLink).mockReset();
});

afterEach(() => localStorage.clear());

it('joins once and lands on the team page with a fresh session', async () => {
  vi.mocked(joinWithInviteLink).mockResolvedValue({ id: 't5', name: 'Rakia' });
  renderPage();

  expect(await screen.findByText('landed on /teams/t5')).toBeInTheDocument();
  expect(joinWithInviteLink).toHaveBeenCalledTimes(1);
  expect(joinWithInviteLink).toHaveBeenCalledWith('tok-1');
  expect(vi.mocked(getMe).mock.calls.length).toBeGreaterThan(1); // refreshed after joining
});

it('asks a visitor to sign in and remembers the link for after', async () => {
  vi.mocked(getMe).mockResolvedValue(SIGNED_OUT);
  renderPage();

  expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent('Sign in first');
  expect(screen.getByRole('link', { name: 'SIGN IN' })).toHaveAttribute('href', '/#register');
  expect(joinWithInviteLink).not.toHaveBeenCalled();
  expect(takeAfterSignIn()).toBe('/join/tok-1');
});

it('explains a dead link', async () => {
  vi.mocked(joinWithInviteLink).mockRejectedValue(new ApiError(404, 'not_found', 'nope'));
  renderPage();

  expect(await screen.findByRole('alert')).toHaveTextContent(i18n.t('join.deadLink'));
  expect(screen.getByRole('link', { name: 'ALL TEAMS' })).toHaveAttribute('href', '/teams');
});

it('explains a full team', async () => {
  vi.mocked(joinWithInviteLink).mockRejectedValue(new ApiError(409, 'team_full', 'full'));
  renderPage();

  expect(await screen.findByRole('alert')).toHaveTextContent(i18n.t('errors.team_full'));
  expect(screen.getByRole('link', { name: 'ALL TEAMS' })).toBeInTheDocument();
});

it('points someone already in a team to their team', async () => {
  vi.mocked(getMe).mockResolvedValue(signedIn({ id: 't2', name: 'Mine', members: [] }));
  vi.mocked(joinWithInviteLink).mockRejectedValue(new ApiError(409, 'already_in_team', 'in a team'));
  renderPage();

  expect(await screen.findByRole('alert')).toHaveTextContent(i18n.t('errors.already_in_team'));
  expect(screen.getByRole('link', { name: 'OPEN MY TEAM' })).toHaveAttribute('href', '/teams/t2');
});

it('sends an incomplete profile to the account page', async () => {
  vi.mocked(joinWithInviteLink).mockRejectedValue(new ApiError(409, 'profile_incomplete', 'profile'));
  renderPage();

  expect(await screen.findByRole('alert')).toHaveTextContent(i18n.t('errors.profile_incomplete'));
  expect(screen.getByRole('link', { name: 'COMPLETE YOUR PROFILE' })).toHaveAttribute('href', '/account');
});

it('lets the person try again after other errors', async () => {
  vi.mocked(joinWithInviteLink)
    .mockRejectedValueOnce(new ApiError(500, 'internal_error', 'boom'))
    .mockResolvedValueOnce({ id: 't5' });
  renderPage();

  expect(await screen.findByRole('alert')).toHaveTextContent(i18n.t('errors.internal_error'));
  await userEvent.click(screen.getByRole('button', { name: 'TRY AGAIN' }));
  expect(await screen.findByText('landed on /teams/t5')).toBeInTheDocument();
  expect(joinWithInviteLink).toHaveBeenCalledTimes(2);
});
