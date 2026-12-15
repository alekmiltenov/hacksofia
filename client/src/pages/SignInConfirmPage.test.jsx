import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { ApiError } from '../api/client.js';
import { confirmSignInLink, getMe, getSignInLinkEmail, joinWithInviteLink } from '../api/hackathonApi.js';
import { SessionProvider } from '../hooks/useSession.jsx';
import i18n from '../i18n/i18n.js';
import { rememberAfterSignIn } from '../utils/afterSignIn.js';
import JoinPage from './JoinPage.jsx';
import SignInConfirmPage from './SignInConfirmPage.jsx';

vi.mock('../api/hackathonApi.js', () => ({
  confirmSignInLink: vi.fn(),
  getMe: vi.fn(),
  getSignInLinkEmail: vi.fn(),
  joinWithInviteLink: vi.fn(),
  signOut: vi.fn(),
}));

const SIGNED_OUT = { user: null, team: null, joinRequests: [], invitations: [] };
const signedIn = (user, team = null) => ({ ...SIGNED_OUT, user: { id: 'u1', name: '', ...user }, team });

function Landed() {
  const { pathname } = useLocation();
  return <p>landed on {pathname}</p>;
}

function renderPage(url = '/sign-in/confirm?token=abc') {
  render(
    <SessionProvider>
      <MemoryRouter initialEntries={[url]}>
        <Routes>
          <Route path="/sign-in/confirm" element={<SignInConfirmPage />} />
          <Route path="/join/:token" element={<JoinPage />} />
          <Route path="*" element={<Landed />} />
        </Routes>
      </MemoryRouter>
    </SessionProvider>,
  );
}

const confirmButton = () => screen.findByRole('button', { name: 'SIGN IN' });

beforeAll(() => i18n.changeLanguage('en'));

beforeEach(() => {
  vi.mocked(getMe).mockReset().mockResolvedValue(SIGNED_OUT);
  vi.mocked(getSignInLinkEmail).mockReset().mockResolvedValue('ana@example.com');
  vi.mocked(confirmSignInLink).mockReset().mockResolvedValue(undefined);
  vi.mocked(joinWithInviteLink).mockReset();
});

it('asks before signing in and never confirms by itself', async () => {
  renderPage();

  await confirmButton();
  expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Sign in as ana@example.com?');
  await waitFor(() => expect(document.title).toBe('SIGN IN · HackSofia'));
  expect(getSignInLinkEmail).toHaveBeenCalledWith('abc');
  expect(confirmSignInLink).not.toHaveBeenCalled();
});

it('confirms on click and sends an incomplete profile to the profile step', async () => {
  vi.mocked(getMe)
    .mockResolvedValueOnce(SIGNED_OUT)
    .mockResolvedValueOnce(signedIn({ email: 'ana@example.com', isProfileComplete: false }));
  renderPage();

  await userEvent.click(await confirmButton());

  expect(confirmSignInLink).toHaveBeenCalledWith('abc');
  expect(await screen.findByText('landed on /account')).toBeInTheDocument();
});

it('sends someone whose account could not be loaded after signing in to the account page, which can retry', async () => {
  vi.mocked(getMe).mockResolvedValueOnce(SIGNED_OUT).mockRejectedValueOnce(new ApiError(500, 'internal_error', 'boom'));
  renderPage();

  await userEvent.click(await confirmButton());

  expect(await screen.findByText('landed on /account')).toBeInTheDocument();
});

// Someone opened the invite link on a shared computer and walked away; the next person signs in there
it('goes back to an invite link opened before signing in, once, and joins nobody without a click', async () => {
  rememberAfterSignIn('/join/tok-1');
  vi.mocked(getMe)
    .mockResolvedValueOnce(SIGNED_OUT)
    .mockResolvedValueOnce(signedIn({ email: 'bo@example.com', isProfileComplete: true }));
  renderPage();

  await userEvent.click(await confirmButton());

  expect(await screen.findByRole('heading', { level: 1, name: 'Join this team?' })).toBeInTheDocument();
  expect(screen.getByText(/as bo@example.com\?/)).toBeInTheDocument();
  expect(joinWithInviteLink).not.toHaveBeenCalled();
  expect(localStorage.getItem('hacksofia-after-sign-in')).toBeNull();
});

it('sends a complete profile to their team', async () => {
  vi.mocked(getMe)
    .mockResolvedValueOnce(SIGNED_OUT)
    .mockResolvedValueOnce(signedIn({ email: 'ana@example.com', isProfileComplete: true }, { id: 't7' }));
  renderPage();

  await userEvent.click(await confirmButton());

  expect(await screen.findByText('landed on /teams/t7')).toBeInTheDocument();
});

it('warns when someone else is signed in on this browser', async () => {
  vi.mocked(getMe).mockResolvedValue(signedIn({ email: 'boris@example.com', isProfileComplete: true }));
  renderPage();

  await confirmButton();
  expect(screen.getByRole('alert')).toHaveTextContent('You’re signed in as boris@example.com.');
  expect(screen.getByRole('alert')).toHaveTextContent('switches this browser to ana@example.com');
});

it('offers a new link when the link is expired or used', async () => {
  vi.mocked(getSignInLinkEmail).mockRejectedValue({ code: 'invalid_sign_in_link' });
  renderPage();

  expect(await screen.findByRole('heading', { name: 'This link doesn’t work any more' })).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'REQUEST A NEW LINK' })).toHaveAttribute('href', '/#register');
  expect(screen.queryByRole('button', { name: 'SIGN IN' })).not.toBeInTheDocument();
});

it('treats a missing token as a broken link without asking the server', async () => {
  renderPage('/sign-in/confirm');

  expect(await screen.findByRole('heading', { name: 'This link doesn’t work any more' })).toBeInTheDocument();
  expect(getSignInLinkEmail).not.toHaveBeenCalled();
});

it('shows the broken link page when the link was used up before the click', async () => {
  vi.mocked(confirmSignInLink).mockRejectedValue({ code: 'invalid_sign_in_link' });
  renderPage();

  await userEvent.click(await confirmButton());

  expect(await screen.findByRole('heading', { name: 'This link doesn’t work any more' })).toBeInTheDocument();
});

it('explains a refused sign-in and stays on the page', async () => {
  vi.mocked(confirmSignInLink).mockRejectedValue({ code: 'registration_closed' });
  renderPage();

  await userEvent.click(await confirmButton());

  expect(await screen.findByRole('alert')).toHaveTextContent('Sign-ups are closed, so you can’t create a new account. If you already have one, sign in with the email you used for it.');
  expect(getMe).toHaveBeenCalledTimes(1);
});
