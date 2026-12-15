import { StrictMode } from 'react';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../api/client.js';
import { getMe, joinWithInviteLink, signOut } from '../api/hackathonApi.js';
import { SessionProvider, useSession } from '../hooks/useSession.jsx';
import i18n from '../i18n/i18n.js';
import { rememberAfterSignIn, takeAfterSignIn } from '../utils/afterSignIn.js';
import JoinPage from './JoinPage.jsx';

vi.mock('../api/hackathonApi.js', () => ({ getMe: vi.fn(), joinWithInviteLink: vi.fn(), signOut: vi.fn() }));

const SIGNED_OUT = { user: null, team: null, joinRequests: [], invitations: [] };
const USER = { id: 'u1', name: 'Ana', email: 'ana@example.com', isProfileComplete: true };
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

// StrictMode, as in main.jsx: effects run twice in development, and the link must still be used once
function renderPage(entry = '/join/tok-1') {
  render(
    <StrictMode>
      <SessionProvider>
        <MemoryRouter initialEntries={[entry]}>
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

const AFTER_SIGN_IN = { pathname: '/join/tok-1', state: { askFirst: true } };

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

it('lands on the joined team even when the session ended right after joining', async () => {
  vi.mocked(joinWithInviteLink).mockImplementation(async () => {
    vi.mocked(getMe).mockResolvedValue(SIGNED_OUT);
    return { id: 't5', name: 'Rakia' };
  });
  renderPage();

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

it('asks before joining when someone signs in in another tab while the page shows "Sign in first"', async () => {
  vi.mocked(getMe).mockResolvedValue(SIGNED_OUT);
  renderPage();
  await screen.findByRole('heading', { level: 1, name: 'Sign in first' });

  vi.mocked(getMe).mockResolvedValue(signedIn());
  await act(async () => document.dispatchEvent(new Event('visibilitychange')));

  expect(await screen.findByRole('heading', { level: 1, name: 'Join this team?' })).toBeInTheDocument();
  expect(joinWithInviteLink).not.toHaveBeenCalled();
});

it('back from signing in, asks before joining: the person signed in may not be who opened the link', async () => {
  vi.mocked(joinWithInviteLink).mockResolvedValue({ id: 't5', name: 'Rakia' });
  renderPage(AFTER_SIGN_IN);

  expect(await screen.findByRole('heading', { level: 1, name: 'Join this team?' })).toBeInTheDocument();
  expect(screen.getByText(/as ana@example.com\?/)).toBeInTheDocument();
  expect(joinWithInviteLink).not.toHaveBeenCalled();

  await userEvent.click(screen.getByRole('button', { name: 'JOIN THE TEAM' }));
  expect(await screen.findByText('landed on /teams/t5')).toBeInTheDocument();
  expect(joinWithInviteLink).toHaveBeenCalledTimes(1);
});

it('back from signing in, offers the teams list instead of joining', async () => {
  renderPage(AFTER_SIGN_IN);
  await userEvent.click(await screen.findByRole('link', { name: 'ALL TEAMS' }));
  expect(await screen.findByText('landed on /teams')).toBeInTheDocument();
  expect(joinWithInviteLink).not.toHaveBeenCalled();
});

it('stays on the page someone went to while the join was still running', async () => {
  let finishJoining;
  vi.mocked(joinWithInviteLink).mockReturnValue(new Promise((resolve) => (finishJoining = resolve)));
  renderPage(AFTER_SIGN_IN);
  await userEvent.click(await screen.findByRole('button', { name: 'JOIN THE TEAM' }));
  await userEvent.click(screen.getByRole('link', { name: 'ALL TEAMS' }));

  await act(async () => finishJoining({ id: 't5', name: 'Rakia' }));

  expect(screen.getByText('landed on /teams')).toBeInTheDocument();
});

it('forgets the link when someone signs out on this page, so it never reaches the next account', async () => {
  vi.mocked(getMe).mockResolvedValue(signedIn({ id: 't2', name: 'Mine', members: [] }));
  vi.mocked(joinWithInviteLink).mockRejectedValue(new ApiError(409, 'already_in_team', 'in a team'));
  rememberAfterSignIn('/join/older-link');
  renderPage();
  await screen.findByRole('alert');

  vi.mocked(signOut).mockResolvedValue(undefined);
  vi.mocked(getMe).mockResolvedValue(SIGNED_OUT);
  await userEvent.click(screen.getByRole('button', { name: 'sign out' }));

  expect(await screen.findByRole('heading', { level: 1, name: 'Sign in first' })).toBeInTheDocument();
  expect(localStorage.getItem('hacksofia-after-sign-in')).toBeNull();
});

it('turns into "Sign in first" when the session lapsed, instead of a retry that can never work', async () => {
  vi.mocked(joinWithInviteLink).mockRejectedValue(new ApiError(401, 'not_logged_in', 'signed out'));
  renderPage();
  vi.mocked(getMe).mockResolvedValue(SIGNED_OUT);

  expect(await screen.findByRole('heading', { level: 1, name: 'Sign in first' })).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'SIGN IN' })).toBeInTheDocument();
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
  expect(await screen.findByText('landed on /teams/t5')).toBeInTheDocument();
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

describe('another tab switched accounts after this page showed one', () => {
  it('asks again, naming the account signed in now, instead of joining as it', async () => {
    vi.mocked(joinWithInviteLink).mockResolvedValue({ id: 't5', name: 'Rakia' });
    renderPage(AFTER_SIGN_IN);
    expect(await screen.findByText(/as ana@example.com\?/)).toBeInTheDocument();
    vi.mocked(getMe).mockResolvedValue(signedIn(null, BO));

    await userEvent.click(screen.getByRole('button', { name: 'JOIN THE TEAM' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(i18n.t('errors.account_changed'));
    expect(screen.getByText(/as bo@example.com\?/)).toBeInTheDocument();
    expect(joinWithInviteLink).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole('button', { name: 'JOIN THE TEAM' }));
    expect(await screen.findByText('landed on /teams/t5')).toBeInTheDocument();
    expect(joinWithInviteLink).toHaveBeenCalledTimes(1);
  });

  it('asks to sign in when the other tab signed out', async () => {
    renderPage(AFTER_SIGN_IN);
    await screen.findByRole('button', { name: 'JOIN THE TEAM' });
    vi.mocked(getMe).mockResolvedValue(SIGNED_OUT);

    await userEvent.click(screen.getByRole('button', { name: 'JOIN THE TEAM' }));

    expect(await screen.findByRole('heading', { level: 1, name: 'Sign in first' })).toBeInTheDocument();
    expect(joinWithInviteLink).not.toHaveBeenCalled();
  });

  it('asks before a retry joins as someone else', async () => {
    vi.mocked(joinWithInviteLink).mockRejectedValue(new ApiError(500, 'internal_error', 'boom'));
    renderPage();
    await screen.findByRole('alert');
    vi.mocked(getMe).mockResolvedValue(signedIn(null, BO));

    await userEvent.click(screen.getByRole('button', { name: 'TRY AGAIN' }));

    expect(await screen.findByRole('heading', { level: 1, name: 'Join this team?' })).toBeInTheDocument();
    expect(screen.getByText('Join the team as bo@example.com?')).toBeInTheDocument();
    expect(joinWithInviteLink).toHaveBeenCalledTimes(1); // only the first, automatic try
  });
});

it('asks before joining as whoever is signed in once the session can be read again after a failed join', async () => {
  vi.mocked(joinWithInviteLink).mockRejectedValue(new ApiError(409, 'already_in_team', 'in a team'));
  renderPage();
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

describe('Back to an invite page that was already used', () => {
  it('asks instead of joining again after a failed join', async () => {
    vi.mocked(getMe).mockResolvedValue(signedIn({ id: 't2', name: 'Mine', members: [] }));
    vi.mocked(joinWithInviteLink).mockRejectedValue(new ApiError(409, 'already_in_team', 'in a team'));
    renderPage();
    await userEvent.click(await screen.findByRole('link', { name: 'OPEN MY TEAM' }));
    expect(await screen.findByText('landed on /teams/t2')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'back' }));

    expect(await screen.findByRole('heading', { level: 1, name: 'Join this team?' })).toBeInTheDocument();
    // They were signed in all along, so the question mustn't say the link was opened before signing in
    expect(screen.getByText('Join the team as ana@example.com?')).toBeInTheDocument();
    expect(joinWithInviteLink).toHaveBeenCalledTimes(1);
  });

  it('asks instead of joining when Back leads through sign-in to it', async () => {
    vi.mocked(getMe).mockResolvedValue(SIGNED_OUT);
    renderPage();
    await userEvent.click(await screen.findByRole('link', { name: 'SIGN IN' }));
    expect(await screen.findByText('landed on /')).toBeInTheDocument();
    vi.mocked(getMe).mockResolvedValue(signedIn());
    await userEvent.click(screen.getByRole('button', { name: 'read session' }));

    await userEvent.click(screen.getByRole('button', { name: 'back' }));

    expect(await screen.findByRole('heading', { level: 1, name: 'Join this team?' })).toBeInTheDocument();
    expect(joinWithInviteLink).not.toHaveBeenCalled();
  });
});
