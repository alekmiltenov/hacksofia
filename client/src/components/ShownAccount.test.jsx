import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { EventContentProvider } from '../hooks/useEventContent.jsx';
import { SessionProvider } from '../hooks/useSession.jsx';
import i18n from '../i18n/i18n.js';
import Layout from '../Layout.jsx';
import AccountPage from '../pages/AccountPage.jsx';
import AdminGuard from '../pages/admin/AdminGuard.jsx';
import AdminTracksPage from '../pages/admin/AdminTracksPage.jsx';
import CreateTeamPage from '../pages/CreateTeamPage.jsx';
import JoinPage from '../pages/JoinPage.jsx';
import TeamPage from '../pages/TeamPage.jsx';

// The pages with the real api/client.js, against a small stand-in for the server's account check (require-shown-account.ts)

vi.mock('./Banner.jsx', () => ({ default: () => null }));
vi.mock('./Nav.jsx', () => ({ default: () => null }));
vi.mock('./Footer.jsx', () => ({ default: () => null }));
vi.mock('./ThemePicker.jsx', () => ({ default: () => null }));

const PROFILE = { school: 'SMG', grade: '11', skills: ['frontend'], github: null, bio: null, tshirtSize: 'M', allergies: null, phone: '+359888123456', termsVersion: '2026-12-15', locale: 'bg', role: 'admin', isProfileComplete: true };
const ANA = { ...PROFILE, id: 'ana', name: 'Ana Petrova', email: 'ana@example.test' };
const BORIS = { ...PROFILE, id: 'boris', name: 'Boris Ivanov', email: 'boris@example.test' };
const PROJECT = { title: null, description: null, repoUrl: null, websiteUrl: null };
const TEAM = { id: 't1', name: 'Rakia', leaderId: 'ana', members: [ANA, BORIS], mentor: null, track: null, stack: [], openRoles: [], targetSize: null, project: PROJECT };

let signedIn; // whose cookie the browser has
let team; // the team both are in, or null
let changes; // [method, path, account] of every change the server got
let saved; // the paths of the changes it accepted

function json(status, body) {
  return new Response(JSON.stringify(body), { status });
}

async function answer(url, { method, headers }) {
  const path = url.replace('/api', '');
  if (method === 'GET') {
    if (path === '/me') return json(200, { user: signedIn, team });
    if (path === '/teams/t1') return json(200, { team: TEAM });
    return json(200, { tracks: [], mentors: [], settings: { termsVersion: '2026-12-15' }, sponsors: [], people: [], joinRequests: [], invitations: [] });
  }
  changes.push([method, path, headers['X-Account-Id']]);
  if (!signedIn) return json(401, { error: 'not_logged_in' });
  if (headers['X-Account-Id'] !== signedIn.id) return json(409, { error: 'account_changed' });
  saved.push(path);
  return json(200, { user: signedIn, team: TEAM });
}

function open(path) {
  render(
    <EventContentProvider>
      <SessionProvider>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route element={<Layout />}>
              <Route path="/account" element={<AccountPage />} />
              <Route path="/teams/new" element={<CreateTeamPage />} />
              <Route path="/teams/:teamId" element={<TeamPage />} />
              <Route path="/join/:token" element={<JoinPage />} />
              <Route path="/admin" element={<AdminGuard><AdminTracksPage /></AdminGuard>} />
            </Route>
          </Routes>
        </MemoryRouter>
      </SessionProvider>
    </EventContentProvider>,
  );
}

const type = async (label, text) => userEvent.type(await screen.findByLabelText(label), text);
const press = async (name) => userEvent.click(await screen.findByRole('button', { name }));
const message = () => i18n.t('errors.account_changed');

beforeAll(() => i18n.changeLanguage('en'));

beforeEach(() => {
  [signedIn, team, changes, saved] = [ANA, null, [], []];
  vi.stubGlobal('fetch', vi.fn(answer));
  window.scrollTo = vi.fn();
  Element.prototype.scrollIntoView = vi.fn(); // jsdom has no scrolling
});
afterEach(() => vi.unstubAllGlobals());

it.each([
  ['the profile', '/account', null, 'About you', 'SAVE PROFILE', ['PATCH', '/me']],
  ['a new team', '/teams/new', null, /^Team name/, 'CREATE THE TEAM', ['POST', '/teams']],
  ['the project of a shared team', '/teams/t1', TEAM, 'Project title', 'SAVE PROJECT', ['PATCH', '/teams/t1']],
])('saves nothing typed into %s once another tab signed in as someone else, and starts their form empty', async (_, path, theirTeam, label, button, change) => {
  team = theirTeam;
  open(path);
  await type(label, 'Ana wrote this');
  signedIn = BORIS;

  await press(button);

  expect(await screen.findAllByText(message())).toHaveLength(1);
  expect(changes).toEqual([[...change, 'ana']]);
  expect(saved).toEqual([]);
  expect(screen.getByLabelText(label)).toHaveValue('');
});

it('does the same in the admin area, and says it once', async () => {
  open('/admin');
  await press(i18n.t('admin.tracks.add'));
  await type(/Bulgarian/, 'AI');
  signedIn = BORIS;

  await press(i18n.t('admin.resource.save'));

  expect(await screen.findAllByText(message())).toHaveLength(1);
  expect(changes).toEqual([['POST', '/admin/tracks', 'ana']]);
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});

it('deletes nobody’s account once another tab signed in as someone else', async () => {
  open('/account');
  await userEvent.click(await screen.findByRole('tab', { name: 'Danger zone' }));
  await press('DELETE MY ACCOUNT');
  signedIn = BORIS;

  await press('DELETE');

  expect(await screen.findByText(message())).toBeInTheDocument();
  expect(changes).toEqual([['DELETE', '/me', 'ana']]);
  expect(screen.getByRole('heading', { name: /Boris Ivanov/ })).toBeInTheDocument();
  expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
});

it('asks for a team once for the person who pressed, and not for the one signed in now', async () => {
  open('/teams/t1');
  signedIn = BORIS;

  await userEvent.click(await screen.findByRole('button', { name: 'REQUEST TO JOIN →' }));

  expect(await screen.findAllByText(message())).toHaveLength(1);
  expect(changes).toEqual([['POST', '/teams/t1/join-requests', 'ana']]);
});

it('joins with an invite link only after naming the account signed in now', async () => {
  // Another tab switches right after this one read who is signed in, so the join it sends by itself is refused
  vi.mocked(fetch).mockImplementationOnce(async (...request) => {
    const me = await answer(...request);
    signedIn = BORIS;
    return me;
  });
  open('/join/tok-1');

  expect(await screen.findByText('Join the team as boris@example.test?')).toBeInTheDocument();
  expect(await screen.findByText(message())).toBeInTheDocument();
  expect(saved).toEqual([]);

  await press('JOIN THE TEAM');
  await waitFor(() => expect(saved).toEqual(['/join/tok-1']));
});

it('acts for the new account once the page shows it', async () => {
  open('/account');
  await screen.findByRole('heading', { name: /Ana Petrova/ });
  signedIn = BORIS;
  await act(async () => document.dispatchEvent(new Event('visibilitychange')));
  await screen.findByRole('heading', { name: /Boris Ivanov/ });

  await press('SAVE PROFILE');

  await waitFor(() => expect(saved).toEqual(['/me']));
  expect(changes).toEqual([['PATCH', '/me', 'boris']]);
  expect(screen.queryByText(message())).not.toBeInTheDocument();
});

it('keeps the page and what was typed when the session can’t be read after a refusal', async () => {
  open('/teams/new');
  await type(/^Team name/, 'Rakia');
  signedIn = BORIS;
  vi.mocked(fetch).mockImplementation(async (url, options) => (options.method === 'GET' ? json(500, { error: 'internal_error' }) : answer(url, options)));

  await press('CREATE THE TEAM');

  expect(await screen.findByRole('alert')).toHaveTextContent(message());
  expect(screen.getByLabelText(/^Team name/)).toHaveValue('Rakia');
  expect(screen.getByRole('button', { name: 'CREATE THE TEAM' })).toBeEnabled();
  expect(saved).toEqual([]);
});

it.each([
  ['/account', 'About you', 'SAVE PROFILE', 'SIGN IN'],
  ['/teams/new', /^Team name/, 'CREATE THE TEAM', 'SIGN IN TO CREATE A TEAM'],
])('asks to sign in on %s when the other tab only signed out', async (path, label, button, signInLink) => {
  open(path);
  await type(label, 'Ana wrote this');
  signedIn = null;

  await press(button);

  expect(await screen.findByRole('link', { name: signInLink })).toBeInTheDocument();
  expect(screen.getAllByText(message())).toHaveLength(1);
  expect(screen.queryByLabelText(label)).not.toBeInTheDocument();
});

it('asks to sign in when the other tab signed out just before an invite link joins by itself', async () => {
  vi.mocked(fetch).mockImplementationOnce(async (...request) => {
    const me = await answer(...request);
    signedIn = null;
    return me;
  });
  open('/join/tok-1');

  expect(await screen.findByRole('heading', { level: 1, name: 'Sign in first' })).toBeInTheDocument();
  expect(screen.getByText(message())).toBeInTheDocument();
});

it('names the account in changes only, not when it reads', async () => {
  open('/account');
  await screen.findByRole('heading', { name: /Ana Petrova/ });
  vi.mocked(fetch).mockClear();

  await act(async () => document.dispatchEvent(new Event('visibilitychange')));

  expect(fetch).toHaveBeenCalledWith('/api/me', expect.objectContaining({ method: 'GET', headers: {} }));
});
