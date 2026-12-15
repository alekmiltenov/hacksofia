import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Link, MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { ApiError } from '../api/client.js';
import { createTeam, getMe } from '../api/hackathonApi.js';
import { SessionProvider } from '../hooks/useSession.jsx';
import i18n from '../i18n/i18n.js';
import CreateTeamPage from './CreateTeamPage.jsx';

vi.mock('../api/hackathonApi.js', () => ({ createTeam: vi.fn(), getMe: vi.fn(), signOut: vi.fn() }));

const SIGNED_OUT = { user: null, team: null, joinRequests: [], invitations: [] };
const USER = { id: 'u1', name: 'Ana', email: 'ana@example.com', isProfileComplete: true };
const signedIn = (user = USER, team = null) => ({ ...SIGNED_OUT, user, team });

function Landed() {
  const { pathname } = useLocation();
  return <p>landed on {pathname}</p>;
}

function renderPage() {
  render(
    <SessionProvider>
      <MemoryRouter initialEntries={['/teams/new']}>
        <Link to="/account">account</Link>
        <Routes>
          <Route path="/teams/new" element={<CreateTeamPage />} />
          <Route path="*" element={<Landed />} />
        </Routes>
      </MemoryRouter>
    </SessionProvider>,
  );
}

const nameInput = () => screen.findByLabelText(/^Team name/);
const submit = () => userEvent.click(screen.getByRole('button', { name: 'CREATE THE TEAM' }));

beforeAll(() => i18n.changeLanguage('en'));

beforeEach(() => {
  vi.mocked(getMe).mockReset().mockResolvedValue(signedIn());
  vi.mocked(createTeam).mockReset();
});

it('creates the team with the trimmed name, refreshes the session and opens the team page', async () => {
  vi.mocked(createTeam).mockResolvedValue({ id: 't9', name: 'Rakia' });
  renderPage();

  await userEvent.type(await nameInput(), '  Rakia  ');
  await submit();

  expect(createTeam).toHaveBeenCalledWith('Rakia');
  expect(await screen.findByText('landed on /teams/t9')).toBeInTheDocument();
  expect(getMe).toHaveBeenCalledTimes(3); // the first load, the check before creating, the refresh after
});

it('stays on the page someone went to while the team was still being created', async () => {
  let finishCreating;
  vi.mocked(createTeam).mockReturnValue(new Promise((resolve) => (finishCreating = resolve)));
  renderPage();
  await userEvent.type(await nameInput(), 'Rakia');
  await submit();
  await userEvent.click(screen.getByRole('link', { name: 'account' }));

  await act(async () => finishCreating({ id: 't9', name: 'Rakia' }));

  expect(screen.getByText('landed on /account')).toBeInTheDocument();
});

it('checks the name length before sending, counting characters like the backend', async () => {
  renderPage();

  await userEvent.type(await nameInput(), ' ab ');
  await submit();
  expect(screen.getByLabelText(/^Team name/)).toHaveAccessibleDescription(expect.stringContaining('Too short.'));

  await userEvent.clear(screen.getByLabelText(/^Team name/));
  await userEvent.type(screen.getByLabelText(/^Team name/), '🚀'.repeat(40)); // 40 characters, 80 UTF-16 units
  vi.mocked(createTeam).mockResolvedValue({ id: 't1' });
  await submit();
  expect(createTeam).toHaveBeenCalledWith('🚀'.repeat(40));
});

it('shows a taken name and the server field errors on the name field', async () => {
  vi.mocked(createTeam)
    .mockRejectedValueOnce(new ApiError(409, 'team_name_taken', 'taken'))
    .mockRejectedValueOnce(new ApiError(400, 'validation_failed', 'bad', { name: 'invalid' }));
  renderPage();

  await userEvent.type(await nameInput(), 'Rakia');
  await submit();
  expect(await screen.findByText(i18n.t('errors.team_name_taken'))).toBeInTheDocument();
  expect(screen.getByLabelText(/^Team name/)).toHaveAttribute('aria-invalid', 'true');

  await submit();
  expect(await screen.findByText(i18n.t('errors.invalid'))).toBeInTheDocument();
});

it('creates nothing for an account another tab signed in as since the form was shown', async () => {
  renderPage();
  await userEvent.type(await nameInput(), 'Rakia');
  vi.mocked(getMe).mockResolvedValue(signedIn({ ...USER, id: 'u2', email: 'bo@example.com' }));

  await submit();

  expect(await screen.findByRole('alert')).toHaveTextContent(i18n.t('errors.account_changed'));
  expect(createTeam).not.toHaveBeenCalled();
});

it('shows other errors above the form', async () => {
  vi.mocked(createTeam).mockRejectedValue(new ApiError(500, 'internal_error', 'boom'));
  renderPage();

  await userEvent.type(await nameInput(), 'Rakia');
  await submit();
  expect(await screen.findByRole('alert')).toHaveTextContent(i18n.t('errors.internal_error'));
  expect(screen.getByLabelText(/^Team name/)).toBeInTheDocument();
});

it('says so when the connection fails, an error without a code', async () => {
  vi.mocked(createTeam).mockRejectedValue(new TypeError('Failed to fetch'));
  renderPage();

  await userEvent.type(await nameInput(), 'Rakia');
  await submit();
  expect(await screen.findByRole('alert')).toHaveTextContent(i18n.t('errors.unknown'));
});

it('offers a retry when the session can’t be read, instead of asking a signed-in person to sign in', async () => {
  vi.mocked(getMe).mockRejectedValue(new ApiError(502, 'internal_error', 'down'));
  renderPage();

  expect(await screen.findByRole('alert')).toHaveTextContent(i18n.t('errors.internal_error'));
  expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
  expect(screen.queryByRole('link', { name: 'SIGN IN TO CREATE A TEAM' })).not.toBeInTheDocument();
  vi.mocked(getMe).mockResolvedValue(signedIn());
  await userEvent.click(screen.getByRole('button', { name: i18n.t('common.retry') }));
  expect(await nameInput()).toBeInTheDocument();
});

it.each([
  ['already_in_team', signedIn(USER, { id: 't3', name: 'Rakia' }), 'OPEN Rakia →', '/teams/t3'],
  ['profile_incomplete', signedIn({ ...USER, isProfileComplete: false }), 'COMPLETE YOUR PROFILE →', '/account'],
  ['not_logged_in', SIGNED_OUT, 'SIGN IN TO CREATE A TEAM', '/#register'],
])('re-reads the session after %s and shows the way on', async (code, session, linkName, href) => {
  vi.mocked(getMe).mockResolvedValueOnce(signedIn()).mockResolvedValue(session);
  vi.mocked(createTeam).mockRejectedValue(new ApiError(409, code, 'changed meanwhile'));
  renderPage();

  await userEvent.type(await nameInput(), 'Rakia');
  await submit();
  expect(await screen.findByRole('link', { name: linkName })).toHaveAttribute('href', href);
  expect(screen.queryByLabelText(/^Team name/)).not.toBeInTheDocument();
});

it('sends an incomplete profile to the account page instead of showing the form', async () => {
  vi.mocked(getMe).mockResolvedValue(signedIn({ ...USER, isProfileComplete: false }));
  renderPage();

  expect(await screen.findByRole('link', { name: 'COMPLETE YOUR PROFILE →' })).toHaveAttribute('href', '/account');
  expect(screen.queryByLabelText(/^Team name/)).not.toBeInTheDocument();
});

it('points someone already in a team to it', async () => {
  vi.mocked(getMe).mockResolvedValue(signedIn(USER, { id: 't3', name: 'Rakia' }));
  renderPage();
  expect(await screen.findByRole('link', { name: 'OPEN Rakia →' })).toHaveAttribute('href', '/teams/t3');
});

it('asks a visitor to sign in', async () => {
  vi.mocked(getMe).mockResolvedValue(SIGNED_OUT);
  renderPage();
  expect(await screen.findByRole('link', { name: 'SIGN IN TO CREATE A TEAM' })).toHaveAttribute('href', '/#register');
});
