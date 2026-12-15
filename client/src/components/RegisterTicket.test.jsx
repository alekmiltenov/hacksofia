import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { getEventSettings, getGoogleSignInUrl, getMe, getSponsors, getTracks, joinWithInviteLink, requestSignInLink } from '../api/hackathonApi.js';
import { EventContentProvider } from '../hooks/useEventContent.jsx';
import { SessionProvider } from '../hooks/useSession.jsx';
import i18n from '../i18n/i18n.js';
import JoinPage from '../pages/JoinPage.jsx';
import { ToastProvider } from '../ui/Toast.jsx';
import { rememberAfterSignIn } from '../utils/afterSignIn.js';
import RegisterTicket from './RegisterTicket.jsx';

vi.mock('../api/client.js', () => ({ USE_MOCK_DATA: false }));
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

function renderTicket() {
  render(
    <EventContentProvider>
      <SessionProvider>
        <MemoryRouter>
          <ToastProvider>
            <RegisterTicket />
          </ToastProvider>
        </MemoryRouter>
      </SessionProvider>
    </EventContentProvider>,
  );
}

async function sendLink(email) {
  await userEvent.type(screen.getByRole('textbox', { name: 'Email address' }), `${email}{Enter}`);
}

beforeAll(() => i18n.changeLanguage('en'));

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

  expect(requestSignInLink).toHaveBeenCalledWith('ana@example.com', 'turnstile-token');
  expect(await screen.findByText('CHECK YOUR INBOX.')).toBeInTheDocument();
  expect(screen.getByText(/We sent a sign-in link to ana@example.com/)).toBeInTheDocument();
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
  [{ code: 'registration_closed' }, 'Registration is closed.'],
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

const CLOSED_NOTICE = /Registration is closed: no new accounts can be created\. If you already have an account/;

it('says registration is closed, and keeps the sign-in form, once the deadline has passed', async () => {
  vi.mocked(getEventSettings).mockResolvedValue({ registrationDeadline: '2020-01-01T00:00:00.000Z' });
  renderTicket();

  expect(await screen.findByText(CLOSED_NOTICE)).toBeInTheDocument();
  expect(screen.getByRole('textbox', { name: 'Email address' })).toBeInTheDocument();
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

it('marks the Google button busy while it fetches the address, and ignores a second click', async () => {
  vi.mocked(getGoogleSignInUrl).mockReturnValue(new Promise(() => {}));
  renderTicket();
  const google = screen.getByRole('button', { name: /CONTINUE WITH GOOGLE/ });

  await userEvent.click(google);
  await userEvent.click(google);

  expect(google).toHaveAttribute('aria-busy', 'true');
  expect(getGoogleSignInUrl).toHaveBeenCalledTimes(1);
});

it('turns the Google button off while the email link is being sent', async () => {
  vi.mocked(requestSignInLink).mockReturnValue(new Promise(() => {}));
  renderTicket();

  await sendLink('ana@example.com');

  expect(screen.getByRole('button', { name: /CONTINUE WITH GOOGLE/ })).toBeDisabled();
});

function Landed() {
  const { pathname } = useLocation();
  return <p>landed on {pathname}</p>;
}

// Back from Google on the home page, as in main.jsx
function renderHomeAfterGoogle() {
  sessionStorage.setItem('hacksofia-google-sign-in', '1');
  render(
    <EventContentProvider>
      <SessionProvider>
        <MemoryRouter>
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

it('after Google with no invite link, sends an incomplete profile on to the profile step', async () => {
  vi.mocked(getMe).mockResolvedValue({ ...SIGNED_OUT, user: { ...ANA, isProfileComplete: false } });
  renderHomeAfterGoogle();
  expect(await screen.findByText('landed on /account')).toBeInTheDocument();
});
