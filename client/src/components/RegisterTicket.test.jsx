import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeAll, beforeEach, expect, it, onTestFinished, vi } from 'vitest';
import { getEventSettings, getGoogleSignInUrl, getMe, getSponsors, getTracks, joinWithInviteLink, requestSignInLink } from '../api/hackathonApi.js';
import { EventContentProvider } from '../hooks/useEventContent.jsx';
import { SessionProvider } from '../hooks/useSession.jsx';
import i18n from '../i18n/i18n.js';
import JoinPage from '../pages/JoinPage.jsx';
import { ToastProvider } from '../ui/Toast.jsx';
import { rememberAfterSignIn, takeAfterSignIn } from '../utils/afterSignIn.js';
import RegisterTicket from './RegisterTicket.jsx';

vi.mock('../api/hackathonApi.js', () => ({
  getEventSettings: vi.fn(),
  getGoogleSignInUrl: vi.fn(),
  getMe: vi.fn(),
  getSponsors: vi.fn(),
  getTracks: vi.fn(),
  joinWithInviteLink: vi.fn(),
  requestSignInLink: vi.fn(),
  signOut: vi.fn(),
}));
vi.mock('../hooks/useTurnstile.js', () => ({
  useTurnstile: () => ({ containerRef: { current: null }, getToken: () => Promise.resolve('turnstile-token') }),
}));

const SIGNED_OUT = { user: null, team: null, joinRequests: [], invitations: [] };

function Address() {
  const { pathname, search, hash } = useLocation();
  return <p data-testid="address">{pathname + search + hash}</p>;
}

function renderTicket(address = '/') {
  render(
    <EventContentProvider>
      <SessionProvider>
        <MemoryRouter initialEntries={[address]}>
          <ToastProvider>
            <a href="/mentors">Elsewhere</a>
            <RegisterTicket />
            <Address />
          </ToastProvider>
        </MemoryRouter>
      </SessionProvider>
    </EventContentProvider>,
  );
}

async function sendLink(email) {
  await userEvent.type(screen.getByRole('textbox', { name: 'Email address' }), `${email}{Enter}`);
}

beforeAll(() => {
  i18n.changeLanguage('en');
});

beforeEach(() => {
  vi.mocked(getMe).mockReset().mockResolvedValue(SIGNED_OUT);
  vi.mocked(getEventSettings).mockReset().mockResolvedValue({});
  vi.mocked(getSponsors).mockReset().mockResolvedValue([]);
  vi.mocked(getTracks).mockReset().mockResolvedValue([]);
  vi.mocked(requestSignInLink).mockReset().mockResolvedValue(undefined);
  vi.mocked(joinWithInviteLink).mockReset();
});

afterEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});

it('sends the link with the bot check token, then asks to check the inbox', async () => {
  renderTicket();

  await sendLink(' Ana@Example.com ');

  expect(requestSignInLink).toHaveBeenCalledWith('ana@example.com', 'turnstile-token', 'en');
  expect(await screen.findByText('CHECK YOUR INBOX.')).toBeInTheDocument();
  expect(screen.getByText(/We sent a sign-in link to ana@example.com/)).toBeInTheDocument();
  expect(screen.getByRole('status')).toHaveFocus();
});

it('puts focus back in the email field when the form comes back after the notice', async () => {
  renderTicket();
  await sendLink('ana@example.com');
  await userEvent.click(await screen.findByRole('button', { name: 'USE ANOTHER EMAIL' }));

  expect(screen.getByRole('textbox', { name: 'Email address' })).toHaveFocus();
});

it('leaves focus alone when the person moved on while the link was being sent', async () => {
  let finishRequest;
  vi.mocked(requestSignInLink).mockReturnValue(new Promise((resolve) => (finishRequest = resolve)));
  renderTicket();
  await sendLink('ana@example.com');
  const elsewhere = screen.getByRole('link', { name: 'Elsewhere' });
  elsewhere.focus();

  finishRequest();

  expect(await screen.findByText('CHECK YOUR INBOX.')).toBeInTheDocument();
  expect(elsewhere).toHaveFocus();
});

it('keeps the page when the person signed in from another tab while the link was being sent', async () => {
  const user = userEvent.setup();
  renderTicket();
  await sendLink('ana@example.com');
  await user.click(await screen.findByRole('button', { name: 'USE ANOTHER EMAIL' }));
  let finishRequest;
  vi.mocked(requestSignInLink).mockReturnValue(new Promise((resolve) => (finishRequest = resolve)));
  await sendLink('bo@example.com');
  vi.mocked(getMe).mockResolvedValue({
    ...SIGNED_OUT,
    user: { id: 'u1', name: 'Ana Petrova', email: 'ana@example.com', isProfileComplete: true },
  });
  document.dispatchEvent(new Event('visibilitychange'));
  expect(await screen.findByText('HI, ANA.')).toBeInTheDocument();

  finishRequest();

  await act(async () => {});
  expect(screen.getByText('HI, ANA.')).toBeInTheDocument();
});

it('links the privacy policy and the event rules at the form', () => {
  renderTicket();

  expect(screen.getByRole('link', { name: 'Privacy policy' })).toHaveAttribute('href', '/privacy');
  expect(screen.getByRole('link', { name: 'Event rules' })).toHaveAttribute('href', '/rules');
});

it('asks for the email in the language the page is in', async () => {
  await i18n.changeLanguage('bg');
  onTestFinished(() => i18n.changeLanguage('en'));
  renderTicket();

  await userEvent.type(screen.getByRole('textbox'), 'ana@example.com{Enter}');

  expect(requestSignInLink).toHaveBeenCalledWith('ana@example.com', 'turnstile-token', 'bg');
});

it('checks the address before asking the server', async () => {
  renderTicket();

  await sendLink('not-an-email');

  expect(screen.getByRole('alert')).toHaveTextContent('Enter a valid email address.');
  expect(requestSignInLink).not.toHaveBeenCalled();
});

it.each([
  [{ code: 'too_many_requests', retryAfter: 1500 }, 'Too many attempts. Try again in 25 minutes.'],
  [{ code: 'too_many_requests' }, 'Too many attempts. Please wait a while and try again.'],
  [{ code: 'registration_closed' }, 'Sign-ups are closed, so you can’t create a new account. If you already have one, sign in with the email you used for it.'],
  [{ code: 'turnstile_failed' }, 'The bot check failed. Please try again.'],
  [{ code: 'email_delivery_failed' }, 'We couldn’t send the email. Please try again in a moment.'],
  [new TypeError('Failed to fetch'), 'We couldn’t reach the server. Check your connection and try again.'],
])('explains a failed request (%o)', async (error, message) => {
  vi.mocked(requestSignInLink).mockRejectedValue(error);
  renderTicket();

  await sendLink('ana@example.com');

  expect(await screen.findByRole('alert')).toHaveTextContent(message);
  expect(screen.queryByText('CHECK YOUR INBOX.')).not.toBeInTheDocument();
});

const HAVE_ACCOUNT = 'Already have an account? Sign in here with the same email.';
const CLOSED_NOTICE = /Sign-ups are closed: no new accounts can be created\. If you already have an account/;

it('says registration is closed, and keeps the sign-in form, once the deadline has passed', async () => {
  vi.mocked(getEventSettings).mockResolvedValue({ registrationDeadline: '2020-01-01T00:00:00.000Z' });
  renderTicket();

  expect(await screen.findByText(CLOSED_NOTICE)).toBeInTheDocument();
  expect(screen.queryByText(HAVE_ACCOUNT)).not.toBeInTheDocument();
  expect(screen.getByRole('textbox', { name: 'Email address' })).toBeInTheDocument();
});

it.each([
  ['2020-01-01T00:00:00.000Z', 'SIGN IN'],
  [null, 'SIGN UP'],
])('titles the section for a deadline of %s', async (registrationDeadline, title) => {
  vi.mocked(getEventSettings).mockResolvedValue({ registrationDeadline });
  renderTicket();

  expect(await screen.findByRole('heading', { level: 2, name: title })).toBeInTheDocument();
});

it('says the email was saved when sign-ups closed after the page was opened', async () => {
  renderTicket();
  await screen.findByRole('heading', { level: 2, name: 'SIGN UP' });
  vi.mocked(getEventSettings).mockResolvedValue({ signUpsOpen: false });

  await sendLink('ana@example.com');

  expect(await screen.findByText('WE’LL WRITE TO YOU.')).toBeInTheDocument();
});

it('takes the email of new people while sign-ups are off', async () => {
  vi.mocked(getEventSettings).mockResolvedValue({ signUpsOpen: false });
  renderTicket();

  expect(await screen.findByRole('heading', { level: 2, name: 'LEAVE YOUR EMAIL' })).toBeInTheDocument();
  expect(screen.getByText(/Sign-ups aren’t open right now/)).toBeInTheDocument();
  expect(screen.queryByText('03 LINK SENT')).not.toBeInTheDocument();

  await sendLink('ana@example.com');

  expect(await screen.findByText('WE’LL WRITE TO YOU.')).toBeInTheDocument();
  expect(screen.getByText(/We’ll write to ana@example\.com when sign-ups open/)).toBeInTheDocument();
  expect(screen.queryByText('CHECK YOUR INBOX.')).not.toBeInTheDocument();
});

it('does not ask someone who is signed in for their email', async () => {
  vi.mocked(getEventSettings).mockResolvedValue({ signUpsOpen: false });
  vi.mocked(getMe).mockResolvedValue({ ...SIGNED_OUT, user: { id: 'u1', email: 'ana@example.com', name: 'Ana' } });
  renderTicket();

  expect(await screen.findByRole('heading', { level: 2, name: 'WHAT’S NEXT' })).toBeInTheDocument();
  expect(screen.queryByText('LEAVE YOUR EMAIL')).not.toBeInTheDocument();
});

it.each([
  ['is in the future', '2099-01-01T00:00:00.000Z'],
  ['is not set', null],
])('shows no closed notice while the deadline %s', async (_, registrationDeadline) => {
  vi.mocked(getEventSettings).mockResolvedValue({ registrationDeadline });
  renderTicket();

  await act(async () => {}); // let the settings arrive
  expect(screen.getByRole('textbox', { name: 'Email address' })).toBeInTheDocument();
  expect(screen.queryByText(CLOSED_NOTICE)).not.toBeInTheDocument();
  expect(screen.getByText(HAVE_ACCOUNT)).toBeInTheDocument();
});

it('shows who is signed in and sends an incomplete profile on to the profile step', async () => {
  vi.mocked(getMe).mockResolvedValue({
    ...SIGNED_OUT,
    user: { id: 'u1', name: 'Ana Petrova', email: 'ana@example.com', isProfileComplete: false },
  });
  renderTicket();

  expect(await screen.findByText('HI, ANA.')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'FINISH YOUR PROFILE →' })).toHaveAttribute('href', '/account');
  expect(screen.queryByRole('textbox', { name: 'Email address' })).not.toBeInTheDocument();
});

it('tells someone who agreed to older rules that they have changed', async () => {
  vi.mocked(getMe).mockResolvedValue({
    ...SIGNED_OUT,
    user: { id: 'u1', name: 'Ana Petrova', email: 'ana@example.com', isProfileComplete: false, termsVersion: '2026-01-01' },
    team: { id: 't1', name: 'Rakia' },
  });
  renderTicket();

  expect(await screen.findByText(/^Signed in as ana@example\.com\. The event rules or the privacy policy have changed/)).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'FINISH YOUR PROFILE →' })).toHaveAttribute('href', '/account');
  expect(screen.getByRole('link', { name: 'MY TEAM →' })).toHaveAttribute('href', '/teams/t1');
});

it('tells someone who has a team so, instead of offering to create or join one', async () => {
  vi.mocked(getMe).mockResolvedValue({
    ...SIGNED_OUT,
    user: { id: 'u1', name: 'Ana Petrova', email: 'ana@example.com', isProfileComplete: true },
    team: { id: 't1', name: 'Rakia' },
  });
  renderTicket();

  expect(await screen.findByText('Signed in as ana@example.com. You already have a team.')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'MY TEAM →' })).toHaveAttribute('href', '/teams/t1');
});

it('shows the Google button only when the server has Google sign-in', async () => {
  renderTicket();
  await act(async () => {}); // let the settings arrive

  expect(screen.queryByRole('button', { name: /CONTINUE WITH GOOGLE/ })).not.toBeInTheDocument();
});

it('marks the Google button busy while it fetches the address, and ignores a second click', async () => {
  vi.mocked(getEventSettings).mockResolvedValue({ isGoogleSignInEnabled: true });
  vi.mocked(getGoogleSignInUrl).mockReturnValue(new Promise(() => {}));
  renderTicket();
  const google = await screen.findByRole('button', { name: /CONTINUE WITH GOOGLE/ });

  await userEvent.click(google);
  await userEvent.click(google);

  expect(google).toHaveAttribute('aria-busy', 'true');
  expect(getGoogleSignInUrl).toHaveBeenCalledTimes(1);
});

it('works again after the Back button brings the page back from Google', async () => {
  vi.stubGlobal('location', { ...window.location, assign: vi.fn() });
  onTestFinished(() => vi.unstubAllGlobals());
  vi.mocked(getEventSettings).mockResolvedValue({ isGoogleSignInEnabled: true });
  vi.mocked(getGoogleSignInUrl).mockResolvedValue('https://accounts.google.test/');
  renderTicket();
  const google = await screen.findByRole('button', { name: /CONTINUE WITH GOOGLE/ });
  await userEvent.click(google);
  expect(google).toHaveAttribute('aria-busy', 'true');

  await act(async () => window.dispatchEvent(new Event('pagehide')));

  expect(google).not.toHaveAttribute('aria-busy');
  await sendLink('ana@example.com');
  expect(requestSignInLink).toHaveBeenCalledTimes(1);
});

it('shows an empty form after signing out, not the last email address', async () => {
  renderTicket();
  await sendLink('ana@example.com');
  await screen.findByText('CHECK YOUR INBOX.');
  vi.mocked(getMe).mockResolvedValue({
    ...SIGNED_OUT,
    user: { id: 'u1', name: 'Ana Petrova', email: 'ana@example.com', isProfileComplete: true },
  });
  await act(async () => document.dispatchEvent(new Event('visibilitychange')));
  expect(screen.getByText('HI, ANA.')).toBeInTheDocument();
  vi.mocked(getMe).mockResolvedValue(SIGNED_OUT);

  // Signed out in another tab
  await act(async () => document.dispatchEvent(new Event('visibilitychange')));

  const email = screen.getByRole('textbox', { name: 'Email address' });
  expect(email).toHaveValue('');
  expect(email).not.toHaveFocus(); // the focus would pull the page down to the form
  expect(screen.queryByText('CHECK YOUR INBOX.')).not.toBeInTheDocument();
});

it.each([
  ['the link was sent', (request) => request.resolve()],
  ['it failed', (request) => request.reject({ code: 'too_many_requests' })],
])('shows an empty form after signing out when the answer that %s came after the sign-in', async (_, answer) => {
  const request = {};
  vi.mocked(requestSignInLink).mockReturnValue(new Promise((resolve, reject) => Object.assign(request, { resolve, reject })));
  const readAgain = () => act(async () => document.dispatchEvent(new Event('visibilitychange')));
  renderTicket();
  await sendLink('ana@example.com');
  vi.mocked(getMe).mockResolvedValue({
    ...SIGNED_OUT,
    user: { id: 'u1', name: 'Ana Petrova', email: 'ana@example.com', isProfileComplete: true },
  });
  await readAgain();
  expect(screen.getByText('HI, ANA.')).toBeInTheDocument();
  await act(async () => answer(request));

  vi.mocked(getMe).mockResolvedValue(SIGNED_OUT);
  await readAgain();

  expect(screen.getByRole('textbox', { name: 'Email address' })).toHaveValue('');
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});

it('turns the Google button off while the email link is being sent', async () => {
  vi.mocked(getEventSettings).mockResolvedValue({ isGoogleSignInEnabled: true });
  vi.mocked(requestSignInLink).mockReturnValue(new Promise(() => {}));
  renderTicket();
  await screen.findByRole('button', { name: /CONTINUE WITH GOOGLE/ });

  await sendLink('ana@example.com');

  expect(screen.getByRole('button', { name: /CONTINUE WITH GOOGLE/ })).toBeDisabled();
});

it.each([
  ['registration_closed', 'Sign-ups are closed, so you can’t create a new account. If you already have one, sign in with the email you used for it.'],
  ['registration_not_open', 'Sign-ups aren’t open right now, so you can’t create an account yet. We saved your email and will write to you when they open.'],
  ['google_sign_in_failed', 'Google sign-in didn’t finish. Try again or use an email link.'],
])('explains a failed return from Google (%s) and drops the code from the address', async (code, message) => {
  renderTicket(`/?signInError=${code}#register`);

  expect(await screen.findByRole('alert')).toHaveTextContent(message);
  expect(screen.getByTestId('address')).toHaveTextContent(/^\/#register$/);
});

it('shows nothing for a code it does not know, and drops it from the address', async () => {
  renderTicket('/?signInError=Call+this+number#register');

  await act(async () => {}); // let the session arrive
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  expect(screen.getByTestId('address')).toHaveTextContent(/^\/#register$/);
});

function Landed() {
  const { pathname } = useLocation();
  return <p>landed on {pathname}</p>;
}

// Back from Google on the home page, as in main.jsx
function renderHomeAfterGoogle(address = '/') {
  sessionStorage.setItem('hacksofia-google-sign-in', '1');
  render(
    <EventContentProvider>
      <SessionProvider>
        <MemoryRouter initialEntries={[address]}>
          <ToastProvider>
            <Routes>
              <Route path="/" element={<RegisterTicket />} />
              <Route path="/join/:token" element={<JoinPage />} />
              <Route path="*" element={<Landed />} />
            </Routes>
          </ToastProvider>
        </MemoryRouter>
      </SessionProvider>
    </EventContentProvider>,
  );
}

const ANA = { id: 'u1', name: 'Ana Petrova', email: 'ana@example.com', isProfileComplete: true };

it('after Google, goes back to an invite link opened before, and asks before joining', async () => {
  rememberAfterSignIn('/join/tok-1');
  vi.mocked(getMe).mockResolvedValue({ ...SIGNED_OUT, user: ANA });
  renderHomeAfterGoogle();

  expect(await screen.findByRole('heading', { level: 1, name: 'Join this team?' })).toBeInTheDocument();
  expect(screen.getByText(/as ana@example.com\?/)).toBeInTheDocument();
  expect(joinWithInviteLink).not.toHaveBeenCalled();
  expect(localStorage.getItem('hacksofia-after-sign-in')).toBeNull();
});

it('keeps the invite link for the next try when Google sign-in fails', async () => {
  rememberAfterSignIn('/join/tok-1');
  renderHomeAfterGoogle('/?signInError=google_sign_in_failed#register');

  expect(await screen.findByRole('alert')).toBeInTheDocument();
  await waitFor(() => expect(sessionStorage.getItem('hacksofia-google-sign-in')).toBeNull());
  expect(takeAfterSignIn()).toBe('/join/tok-1');
});

it('after Google with no invite link, sends an incomplete profile on to the profile step', async () => {
  vi.mocked(getMe).mockResolvedValue({ ...SIGNED_OUT, user: { ...ANA, isProfileComplete: false } });
  renderHomeAfterGoogle();
  expect(await screen.findByText('landed on /account')).toBeInTheDocument();
});
