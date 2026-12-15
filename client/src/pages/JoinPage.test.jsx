import { StrictMode } from 'react';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { ApiError } from '../api/client.js';
import { getMe, joinWithInviteLink, signOut } from '../api/hackathonApi.js';
import { SessionProvider, useSession } from '../hooks/useSession.jsx';
import i18n from '../i18n/i18n.js';
import { rememberAfterSignIn, takeAfterSignIn } from '../utils/afterSignIn.js';
import JoinPage from './JoinPage.jsx';

vi.mock('../api/hackathonApi.js', () => ({ getMe: vi.fn(), joinWithInviteLink: vi.fn(), signOut: vi.fn() }));

const SIGNED_OUT = { user: null, team: null, joinRequests: [], invitations: [] };
const USER = { id: 'u1', name: 'Ana', email: 'ana@example.com', isProfileComplete: true };
const NEW_USER = { ...USER, isProfileComplete: false };
const BO = { id: 'u2', name: 'Bo', email: 'bo@example.com', isProfileComplete: true };
const signedIn = (team = null, user = USER) => ({ ...SIGNED_OUT, user, team });

function Landed() {
  const { pathname } = useLocation();
  return <p>landed on {pathname}</p>;
}

// The nav's sign-out button, the browser's Back button, and a session read as after signing in elsewhere
function Controls() {
  const { signOut, refresh } = useSession();
  const navigate = useNavigate();
  return (
    <>
      <button type="button" onClick={signOut}>sign out</button>
      <button type="button" onClick={() => navigate(-1)}>back</button>
      <button type="button" onClick={refresh}>read session</button>
    </>
  );
}

// StrictMode, as in main.jsx
function renderPage() {
  render(
    <StrictMode>
      <SessionProvider>
        <MemoryRouter initialEntries={['/join/tok-1']}>
          <Controls />
          <Routes>
            <Route path="/join/:token" element={<JoinPage />} />
            <Route path="*" element={<Landed />} />
          </Routes>
        </MemoryRouter>
      </SessionProvider>
    </StrictMode>,
  );
}

const pressJoin = async () => userEvent.click(await screen.findByRole('button', { name: 'JOIN THE TEAM' }));

beforeAll(() => i18n.changeLanguage('en'));

beforeEach(() => {
  vi.mocked(getMe).mockReset().mockResolvedValue(signedIn());
  vi.mocked(joinWithInviteLink).mockReset();
});

afterEach(() => localStorage.clear());

it('asks which account joins and joins only after a press', async () => {
  vi.mocked(joinWithInviteLink).mockResolvedValue({ id: 't5', name: 'Rakia' });
  renderPage();

  expect(await screen.findByRole('heading', { level: 1, name: 'Join this team?' })).toBeInTheDocument();
  expect(screen.getByText('Join the team as ana@example.com?')).toBeInTheDocument();
  expect(joinWithInviteLink).not.toHaveBeenCalled();

  await pressJoin();
  expect(await screen.findByText('landed on /teams/t5')).toBeInTheDocument();
  expect(joinWithInviteLink).toHaveBeenCalledTimes(1);
  expect(joinWithInviteLink).toHaveBeenCalledWith('tok-1');
  expect(vi.mocked(getMe).mock.calls.length).toBeGreaterThan(1); // refreshed after joining
});

it('lands on the joined team even when the session ended right after joining', async () => {
  vi.mocked(joinWithInviteLink).mockImplementation(async () => {
    vi.mocked(getMe).mockResolvedValue(SIGNED_OUT);
    return { id: 't5', name: 'Rakia' };
  });
  renderPage();
  await pressJoin();

  expect(await screen.findByText('landed on /teams/t5')).toBeInTheDocument();
});

it('asks a visitor to sign in and remembers the link once they go to sign in', async () => {
  vi.mocked(getMe).mockResolvedValue(SIGNED_OUT);
  renderPage();

  expect(await screen.findByRole('heading', { level: 1, name: 'Sign in first' })).toBeInTheDocument();
  expect(localStorage.getItem('hacksofia-after-sign-in')).toBeNull();
  await userEvent.click(screen.getByRole('link', { name: 'SIGN IN' }));

  expect(joinWithInviteLink).not.toHaveBeenCalled();
  expect(takeAfterSignIn()).toBe('/join/tok-1');
});

it.each([
  ['Sign in first', 'someone signs in', SIGNED_OUT, USER],
  ['Complete your profile first', 'the profile is completed', signedIn(null, NEW_USER), USER],
  ['Complete your profile first', 'someone else signs in', signedIn(null, NEW_USER), BO],
])('asks which account joins when the page shows "%s" and %s in another tab', async (title, _, before, person) => {
  vi.mocked(getMe).mockResolvedValue(before);
  renderPage();
  await screen.findByRole('heading', { level: 1, name: title });

  vi.mocked(getMe).mockResolvedValue(signedIn(null, person));
  await act(async () => document.dispatchEvent(new Event('visibilitychange')));

  expect(await screen.findByText(`Join the team as ${person.email}?`)).toBeInTheDocument();
  expect(joinWithInviteLink).not.toHaveBeenCalled();
});

it('offers the teams list instead of joining', async () => {
  renderPage();
  await userEvent.click(await screen.findByRole('link', { name: 'ALL TEAMS' }));
  expect(await screen.findByText('landed on /teams')).toBeInTheDocument();
  expect(joinWithInviteLink).not.toHaveBeenCalled();
});

it('stays on the page someone went to while the join was still running', async () => {
  let finishJoining;
  vi.mocked(joinWithInviteLink).mockReturnValue(new Promise((resolve) => (finishJoining = resolve)));
  renderPage();
  await pressJoin();
  await userEvent.click(screen.getByRole('link', { name: 'ALL TEAMS' }));

  await act(async () => finishJoining({ id: 't5', name: 'Rakia' }));

  expect(screen.getByText('landed on /teams')).toBeInTheDocument();
});

it('forgets the link when someone signs out on this page, so it never reaches the next account', async () => {
  vi.mocked(getMe).mockResolvedValue(signedIn({ id: 't2', name: 'Mine', members: [] }));
  rememberAfterSignIn('/join/older-link');
  renderPage();
  await screen.findByRole('alert');

  vi.mocked(signOut).mockResolvedValue(undefined);
  vi.mocked(getMe).mockResolvedValue(SIGNED_OUT);
  await userEvent.click(screen.getByRole('button', { name: 'sign out' }));

  expect(await screen.findByRole('heading', { level: 1, name: 'Sign in first' })).toBeInTheDocument();
  expect(localStorage.getItem('hacksofia-after-sign-in')).toBeNull();
});

it('offers a retry when the session can’t be read, instead of asking a signed-in person to sign in', async () => {
  vi.mocked(getMe)
    .mockRejectedValueOnce(new ApiError(500, 'internal_error', 'boom'))
    .mockRejectedValueOnce(new ApiError(500, 'internal_error', 'boom')); // StrictMode loads the session twice
  vi.mocked(joinWithInviteLink).mockResolvedValue({ id: 't5' });
  renderPage();

  expect(await screen.findByRole('alert')).toHaveTextContent(i18n.t('errors.internal_error'));
  expect(localStorage.getItem('hacksofia-after-sign-in')).toBeNull();
  await userEvent.click(screen.getByRole('button', { name: 'TRY AGAIN' }));
  // Whoever is signed in by then may not be who opened the link, so it asks
  await userEvent.click(await screen.findByRole('button', { name: 'JOIN THE TEAM' }));
  expect(await screen.findByText('landed on /teams/t5')).toBeInTheDocument();
});

it('explains a dead link', async () => {
  vi.mocked(joinWithInviteLink).mockRejectedValue(new ApiError(404, 'not_found', 'nope'));
  renderPage();
  await pressJoin();

  expect(await screen.findByRole('alert')).toHaveTextContent(i18n.t('join.deadLink'));
  expect(screen.getByRole('link', { name: 'ALL TEAMS' })).toHaveAttribute('href', '/teams');
});

it('explains a full team', async () => {
  vi.mocked(joinWithInviteLink).mockRejectedValue(new ApiError(409, 'team_full', 'full'));
  renderPage();
  await pressJoin();

  expect(await screen.findByRole('alert')).toHaveTextContent(i18n.t('errors.team_full'));
  expect(screen.getByRole('link', { name: 'ALL TEAMS' })).toBeInTheDocument();
});

it('points someone already in a team to their team without asking', async () => {
  vi.mocked(getMe).mockResolvedValue(signedIn({ id: 't2', name: 'Mine', members: [] }));
  renderPage();

  expect(await screen.findByRole('alert')).toHaveTextContent(i18n.t('errors.already_in_team'));
  expect(screen.getByRole('link', { name: 'OPEN MY TEAM' })).toHaveAttribute('href', '/teams/t2');
  expect(joinWithInviteLink).not.toHaveBeenCalled();
});

it('asks once someone left their team in another tab', async () => {
  vi.mocked(getMe).mockResolvedValue(signedIn({ id: 't2', name: 'Mine', members: [] }));
  renderPage();
  await screen.findByRole('alert');

  vi.mocked(getMe).mockResolvedValue(signedIn());
  await userEvent.click(screen.getByRole('button', { name: 'read session' }));

  expect(await screen.findByText('Join the team as ana@example.com?')).toBeInTheDocument();
});

it('sends an incomplete profile to the account page without joining, and remembers the link', async () => {
  vi.mocked(getMe).mockResolvedValue(signedIn(null, NEW_USER));
  renderPage();

  expect(await screen.findByRole('heading', { level: 1, name: 'Complete your profile first' })).toBeInTheDocument();
  await userEvent.click(screen.getByRole('link', { name: 'COMPLETE YOUR PROFILE' }));

  expect(joinWithInviteLink).not.toHaveBeenCalled();
  expect(takeAfterSignIn()).toBe('/join/tok-1');
});

it('shows the profile step too when the server says the profile is incomplete after the page thought it was not', async () => {
  vi.mocked(joinWithInviteLink).mockRejectedValue(new ApiError(409, 'profile_incomplete', 'profile'));
  renderPage();
  await screen.findByRole('button', { name: 'JOIN THE TEAM' });
  vi.mocked(getMe).mockResolvedValue(signedIn(null, NEW_USER));
  await pressJoin();

  expect(await screen.findByRole('heading', { level: 1, name: 'Complete your profile first' })).toBeInTheDocument();
  await userEvent.click(screen.getByRole('link', { name: 'COMPLETE YOUR PROFILE' }));
  expect(takeAfterSignIn()).toBe('/join/tok-1');
});

it('lets the person try again after other errors, and first names who is signed in by then', async () => {
  vi.mocked(joinWithInviteLink)
    .mockRejectedValueOnce(new ApiError(500, 'internal_error', 'boom'))
    .mockResolvedValueOnce({ id: 't5' });
  renderPage();
  await pressJoin();
  expect(await screen.findByRole('alert')).toHaveTextContent(i18n.t('errors.internal_error'));
  vi.mocked(getMe).mockResolvedValue(signedIn(null, BO)); // another tab signed in as someone else
  await userEvent.click(screen.getByRole('button', { name: 'read session' }));

  await userEvent.click(screen.getByRole('button', { name: 'TRY AGAIN' }));

  expect(await screen.findByText('Join the team as bo@example.com?')).toBeInTheDocument();
  expect(joinWithInviteLink).toHaveBeenCalledTimes(1);
  await userEvent.click(screen.getByRole('button', { name: 'JOIN THE TEAM' }));
  expect(await screen.findByText('landed on /teams/t5')).toBeInTheDocument();
});

it('names whoever is signed in once the session can be read again after a failed join', async () => {
  vi.mocked(joinWithInviteLink).mockRejectedValue(new ApiError(409, 'already_in_team', 'in a team'));
  renderPage();
  await pressJoin();
  await screen.findByRole('alert');
  vi.mocked(signOut).mockResolvedValue(undefined);
  vi.mocked(getMe)
    .mockRejectedValueOnce(new ApiError(500, 'internal_error', 'boom')) // right after signing out
    .mockResolvedValue(signedIn(null, BO)); // who signed in in another tab meanwhile
  await userEvent.click(screen.getByRole('button', { name: 'sign out' }));

  await userEvent.click(await screen.findByRole('button', { name: 'TRY AGAIN' }));

  expect(await screen.findByText('Join the team as bo@example.com?')).toBeInTheDocument();
  expect(joinWithInviteLink).toHaveBeenCalledTimes(1);
});

it('asks again on Back to an invite page that was already used', async () => {
  vi.mocked(joinWithInviteLink).mockRejectedValue(new ApiError(409, 'team_full', 'full'));
  renderPage();
  await pressJoin();
  await screen.findByRole('alert');
  await userEvent.click(screen.getByRole('link', { name: 'ALL TEAMS' }));
  expect(await screen.findByText('landed on /teams')).toBeInTheDocument();

  await userEvent.click(screen.getByRole('button', { name: 'back' }));

  expect(await screen.findByRole('heading', { level: 1, name: 'Join this team?' })).toBeInTheDocument();
  expect(screen.getByText('Join the team as ana@example.com?')).toBeInTheDocument();
  expect(joinWithInviteLink).toHaveBeenCalledTimes(1);
});
