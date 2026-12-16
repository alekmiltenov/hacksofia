import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { acceptInvitation, cancelJoinRequest, declineInvitation, getMe, getTeam, updateMe } from '../../api/hackathonApi.js';
import { SessionProvider } from '../../hooks/useSession.jsx';
import i18n from '../../i18n/i18n.js';
import { ToastProvider } from '../../ui/Toast.jsx';
import AccountPage from '../AccountPage.jsx';

vi.mock('../../api/hackathonApi.js', () => ({
  acceptInvitation: vi.fn(),
  cancelJoinRequest: vi.fn(),
  declineInvitation: vi.fn(),
  getMe: vi.fn(),
  getTeam: vi.fn(),
  updateMe: vi.fn(),
}));

vi.mock('../../hooks/useEventContent.jsx', () => ({ useEventContent: () => ({ termsVersion: '2026-12-15', refreshSettings: vi.fn() }) }));

const USER = { id: 'u1', email: 'ana@example.com', name: 'Ana Petrova', skills: ['frontend'], locale: 'en', isProfileComplete: true };
const INVITATION = { id: 'i1', createdAt: '2026-12-14T10:00:00.000Z', team: { id: 't1', name: 'Rakia' } };
const JOIN_REQUEST = { id: 'j1', createdAt: '2026-12-14T11:00:00.000Z', team: { id: 't2', name: 'Tram 5' } };
const me = ({ invitations = [], joinRequests = [], user = USER } = {}) => ({ user, team: null, invitations, joinRequests });

function Landed() {
  const { pathname } = useLocation();
  return <p>landed on {pathname}</p>;
}

function renderPage() {
  render(
    <SessionProvider>
      <MemoryRouter initialEntries={['/account']}>
        <ToastProvider>
          <Routes>
            <Route path="/account" element={<AccountPage />} />
            <Route path="*" element={<Landed />} />
          </Routes>
        </ToastProvider>
      </MemoryRouter>
    </SessionProvider>,
  );
}

async function openInbox() {
  renderPage();
  await userEvent.click(await screen.findByRole('tab', { name: /^Inbox/ }));
}

const inboxTab = () => screen.getByRole('tab', { name: /^Inbox/ });
const button = (name) => screen.getByRole('button', { name });

beforeAll(() => i18n.changeLanguage('en'));

beforeEach(() => {
  vi.mocked(getMe).mockReset().mockResolvedValue(me({ invitations: [INVITATION], joinRequests: [JOIN_REQUEST] }));
  vi.mocked(getTeam).mockReset().mockImplementation(async (id) => ({ id, members: id === 't1' ? [{}, {}] : [{}] }));
  vi.mocked(acceptInvitation).mockReset().mockResolvedValue(undefined);
  vi.mocked(declineInvitation).mockReset().mockResolvedValue(undefined);
  vi.mocked(cancelJoinRequest).mockReset().mockResolvedValue(undefined);
});

afterEach(() => vi.unstubAllGlobals());

it('lists pending invitations and requests with their teams and counts them on the tab', async () => {
  await openInbox();

  expect(screen.getByRole('link', { name: 'Rakia' })).toHaveAttribute('href', '/teams/t1');
  expect(screen.getByRole('link', { name: 'Tram 5' })).toHaveAttribute('href', '/teams/t2');
  expect(await screen.findByText('2 members')).toBeInTheDocument();
  expect(await screen.findByText('1 member')).toBeInTheDocument();
  expect(inboxTab()).toHaveAccessibleName('Inbox 2 pending');
  expect(screen.queryByText('Nothing pending')).not.toBeInTheDocument();
});

it('tells the person an admin put them in a team until they dismiss it', async () => {
  const placed = { ...me({ user: { ...USER, placedInTeamId: 't1' } }), team: { id: 't1', name: 'Rakia' } };
  vi.mocked(getMe).mockResolvedValue(placed);
  await openInbox();

  expect(screen.getByRole('heading', { name: 'An organizer put you in this team' })).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Rakia' })).toHaveAttribute('href', '/teams/t1');
  expect(inboxTab()).toHaveAccessibleName('Inbox 1 pending');

  vi.mocked(getMe).mockResolvedValue({ ...placed, user: { ...USER, placedInTeamId: null } });
  await userEvent.click(button('GOT IT, I’m now in Rakia'));

  expect(await screen.findByText('Nothing pending')).toBeInTheDocument();
  expect(updateMe).toHaveBeenCalledExactlyOnceWith({ placedInTeamId: null });
  expect(inboxTab()).toHaveAccessibleName('Inbox');
});

it('shows no notice once the person is in another team', async () => {
  vi.mocked(getMe).mockResolvedValue({ ...me({ user: { ...USER, placedInTeamId: 't1' } }), team: { id: 't2', name: 'Tram 5' } });
  await openInbox();

  expect(screen.getByText('Nothing pending')).toBeInTheDocument();
  expect(inboxTab()).toHaveAccessibleName('Inbox');
});

it('shows the empty state and no badge when nothing is pending', async () => {
  vi.mocked(getMe).mockResolvedValue(me());
  await openInbox();

  expect(screen.getByText('Nothing pending')).toBeInTheDocument();
  expect(inboxTab()).toHaveAccessibleName('Inbox');
});

it('accepts an invitation, refreshes the session and goes to the team page', async () => {
  await openInbox();

  await userEvent.click(button('ACCEPT the invitation from Rakia'));

  expect(await screen.findByText('landed on /teams/t1')).toBeInTheDocument();
  expect(acceptInvitation).toHaveBeenCalledWith('i1');
  expect(getMe).toHaveBeenCalledTimes(2);
});

it('sends one answer at a time: the clicked button is busy and every other one is disabled', async () => {
  let finish;
  vi.mocked(acceptInvitation).mockReturnValue(new Promise((resolve) => (finish = resolve)));
  await openInbox();

  await userEvent.click(button('ACCEPT the invitation from Rakia'));

  expect(button('ACCEPT the invitation from Rakia')).toHaveAttribute('aria-busy', 'true');
  expect(button('DECLINE the invitation from Rakia')).toBeDisabled();
  expect(button('CANCEL REQUEST to join Tram 5')).toBeDisabled();
  finish();
  expect(await screen.findByText('landed on /teams/t1')).toBeInTheDocument();
});

it('declines an invitation and takes it off the list and the badge', async () => {
  await openInbox();
  vi.mocked(getMe).mockResolvedValue(me({ joinRequests: [JOIN_REQUEST] }));

  await userEvent.click(button('DECLINE the invitation from Rakia'));

  expect(await screen.findByText('Invitation declined.')).toBeInTheDocument();
  expect(declineInvitation).toHaveBeenCalledWith('i1');
  expect(screen.queryByRole('link', { name: 'Rakia' })).not.toBeInTheDocument();
  expect(inboxTab()).toHaveAccessibleName('Inbox 1 pending');
});

it('cancels a join request', async () => {
  vi.mocked(getMe).mockResolvedValue(me({ joinRequests: [JOIN_REQUEST] }));
  await openInbox();
  vi.mocked(getMe).mockResolvedValue(me());

  await userEvent.click(button('CANCEL REQUEST to join Tram 5'));

  expect(await screen.findByText('Nothing pending')).toBeInTheDocument();
  expect(cancelJoinRequest).toHaveBeenCalledWith('j1');
  expect(screen.getByText('Request cancelled.')).toBeInTheDocument();
});

// Answering with the keyboard: the answered item's buttons are gone afterwards, so focus must go somewhere useful
async function answerWithKeyboard(name) {
  button(name).focus();
  await userEvent.keyboard('{Enter}');
}

it('moves focus to the next item after declining one', async () => {
  await openInbox();
  vi.mocked(getMe).mockResolvedValue(me({ joinRequests: [JOIN_REQUEST] }));

  await answerWithKeyboard('DECLINE the invitation from Rakia');

  await waitFor(() => expect(button('CANCEL REQUEST to join Tram 5')).toHaveFocus());
});

it('moves focus to the next item when the accepted invitation is gone', async () => {
  vi.mocked(acceptInvitation).mockRejectedValue({ code: 'not_found' });
  await openInbox();
  vi.mocked(getMe).mockResolvedValue(me({ joinRequests: [JOIN_REQUEST] }));

  await answerWithKeyboard('ACCEPT the invitation from Rakia');

  expect(await screen.findByRole('alert')).toBeInTheDocument();
  await waitFor(() => expect(button('CANCEL REQUEST to join Tram 5')).toHaveFocus());
});

it('moves focus to the item above once the bottom one is answered', async () => {
  await openInbox();
  vi.mocked(getMe).mockResolvedValue(me({ invitations: [INVITATION] }));

  await answerWithKeyboard('CANCEL REQUEST to join Tram 5');

  await waitFor(() => expect(button('ACCEPT the invitation from Rakia')).toHaveFocus());
});

it('moves focus to the inbox tab once the last item is answered', async () => {
  vi.mocked(getMe).mockResolvedValue(me({ joinRequests: [JOIN_REQUEST] }));
  await openInbox();
  vi.mocked(getMe).mockResolvedValue(me());

  await answerWithKeyboard('CANCEL REQUEST to join Tram 5');

  await waitFor(() => expect(inboxTab()).toHaveFocus());
});

it('moves focus to the inbox heading on phones once the last item is answered', async () => {
  vi.stubGlobal('matchMedia', () => Object.assign(new EventTarget(), { matches: true }));
  vi.mocked(getMe).mockResolvedValue(me({ invitations: [INVITATION] }));
  renderPage();
  await screen.findByRole('link', { name: 'Rakia' });
  vi.mocked(getMe).mockResolvedValue(me());

  await answerWithKeyboard('DECLINE the invitation from Rakia');

  await waitFor(() => expect(screen.getByRole('heading', { name: 'Inbox' })).toHaveFocus());
});

it('leaves focus where the person moved it while the answer was sent', async () => {
  let finishDecline;
  vi.mocked(declineInvitation).mockImplementation(() => new Promise((resolve) => (finishDecline = resolve)));
  await openInbox();
  vi.mocked(getMe).mockResolvedValue(me({ joinRequests: [JOIN_REQUEST] }));

  await answerWithKeyboard('DECLINE the invitation from Rakia');
  inboxTab().focus();
  finishDecline();

  expect(await screen.findByText('Invitation declined.')).toBeInTheDocument();
  await waitFor(() => expect(button('CANCEL REQUEST to join Tram 5')).toBeEnabled());
  expect(inboxTab()).toHaveFocus();
});

it('keeps focus on the button when the answer fails and the item stays', async () => {
  vi.mocked(acceptInvitation).mockRejectedValue({ code: 'team_full' });
  await openInbox();

  await answerWithKeyboard('ACCEPT the invitation from Rakia');

  expect(await screen.findByRole('alert')).toBeInTheDocument();
  expect(button('ACCEPT the invitation from Rakia')).toHaveFocus();
});

it.each([
  ['team_full', 'This team is already full.'],
  ['already_in_team', 'You’re already in a team. To join another one, leave it first.'],
])('explains %s and keeps the invitation that is still pending', async (code, message) => {
  vi.mocked(acceptInvitation).mockRejectedValue({ code });
  await openInbox();

  await userEvent.click(button('ACCEPT the invitation from Rakia'));

  expect(await screen.findByRole('alert')).toHaveTextContent(message);
  expect(screen.getByRole('link', { name: 'Rakia' })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'GO TO PROFILE' })).not.toBeInTheDocument();
  expect(getMe).toHaveBeenCalledTimes(2);
});

it('drops an invitation that is gone and says why', async () => {
  vi.mocked(declineInvitation).mockRejectedValue({ code: 'not_found' });
  await openInbox();
  vi.mocked(getMe).mockResolvedValue(me());

  await userEvent.click(button('DECLINE the invitation from Rakia'));

  expect(await screen.findByRole('alert')).toHaveTextContent('This no longer exists. Reload the page to see what changed.');
  expect(await screen.findByText('Nothing pending')).toBeInTheDocument();
});

it('links an incomplete profile to the Profile section', async () => {
  vi.mocked(getMe).mockResolvedValue(me({ invitations: [INVITATION], user: { ...USER, isProfileComplete: false } }));
  vi.mocked(acceptInvitation).mockRejectedValue({ code: 'profile_incomplete' });
  await openInbox();

  await userEvent.click(button('ACCEPT the invitation from Rakia'));
  await userEvent.click(await screen.findByRole('button', { name: 'GO TO PROFILE' }));

  expect(screen.getByRole('tab', { name: 'Profile' })).toHaveAttribute('aria-selected', 'true');
  expect(screen.getByLabelText(/^Name/)).toHaveFocus();
});
