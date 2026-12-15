import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { ApiError } from '../../api/client.js';
import { cancelJoinRequest, getMe, requestToJoin } from '../../api/hackathonApi.js';
import { useJoinRequest } from '../../hooks/useJoinRequest.js';
import { SessionProvider } from '../../hooks/useSession.jsx';
import i18n from '../../i18n/i18n.js';
import JoinRequestPanel from './JoinRequestPanel.jsx';

vi.mock('../../api/hackathonApi.js', () => ({
  cancelJoinRequest: vi.fn(),
  getMe: vi.fn(),
  requestToJoin: vi.fn(),
  signOut: vi.fn(),
}));

const SIGNED_OUT = { user: null, team: null, joinRequests: [], invitations: [] };
const USER = { id: 'u1', name: 'Ana', isProfileComplete: true };
const PENDING = { id: 'jr1', createdAt: '2026-12-14T10:00:00Z', team: { id: 't1', name: 'Rakia' } };
const BO = { id: 'u2', name: 'Bo', isProfileComplete: true };
const signedIn = (joinRequests = [], user = USER) => ({ ...SIGNED_OUT, user, joinRequests });

// The panel as the team page uses it, for team t1
function TeamJoin({ isFull = false }) {
  const join = useJoinRequest('t1');
  return <JoinRequestPanel join={join} isFull={isFull} />;
}

function renderPanel(props) {
  render(
    <SessionProvider>
      <MemoryRouter>
        <TeamJoin {...props} />
      </MemoryRouter>
    </SessionProvider>,
  );
}

beforeAll(() => i18n.changeLanguage('en'));

beforeEach(() => {
  vi.mocked(getMe).mockReset().mockResolvedValue(signedIn());
  vi.mocked(requestToJoin).mockReset().mockResolvedValue(undefined);
  vi.mocked(cancelJoinRequest).mockReset().mockResolvedValue(undefined);
});

it('sends a request and then shows it as pending, from the refreshed session', async () => {
  vi.mocked(requestToJoin).mockImplementation(async () => {
    vi.mocked(getMe).mockResolvedValue(signedIn([PENDING]));
  });
  renderPanel();

  await userEvent.click(await screen.findByRole('button', { name: 'REQUEST TO JOIN →' }));

  expect(requestToJoin).toHaveBeenCalledWith('t1');
  expect(await screen.findByText('REQUEST PENDING')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'REQUEST TO JOIN →' })).not.toBeInTheDocument();
  // the pressed button is gone: focus moves to the pending text, so keyboard and screen reader users hear it
  expect(screen.getByText(i18n.t('team.join.pendingText')).parentElement).toHaveFocus();
});

it('says so when a request was sent but the session can’t be read again, and doesn’t send it twice', async () => {
  vi.mocked(requestToJoin).mockImplementation(async () => {
    vi.mocked(getMe).mockRejectedValue(new ApiError(500, 'internal_error', 'boom'));
  });
  renderPanel();
  await userEvent.click(await screen.findByRole('button', { name: 'REQUEST TO JOIN →' }));
  expect(await screen.findByRole('alert')).toHaveTextContent(i18n.t('errors.internal_error'));
  vi.mocked(getMe).mockResolvedValue(signedIn([PENDING]));

  await userEvent.click(screen.getByRole('button', { name: 'REQUEST TO JOIN →' }));

  expect(await screen.findByText('REQUEST PENDING')).toBeInTheDocument();
  expect(requestToJoin).toHaveBeenCalledTimes(1);
});

it('doesn’t cancel twice when the session couldn’t be read after the first time', async () => {
  vi.mocked(getMe).mockResolvedValue(signedIn([PENDING]));
  vi.mocked(cancelJoinRequest).mockImplementation(async () => {
    vi.mocked(getMe).mockRejectedValue(new ApiError(500, 'internal_error', 'boom'));
  });
  renderPanel();
  await userEvent.click(await screen.findByRole('button', { name: 'CANCEL REQUEST' }));
  await screen.findByRole('alert');
  vi.mocked(getMe).mockResolvedValue(signedIn());

  await userEvent.click(screen.getByRole('button', { name: 'CANCEL REQUEST' }));

  expect(await screen.findByRole('button', { name: 'REQUEST TO JOIN →' })).toBeInTheDocument();
  expect(cancelJoinRequest).toHaveBeenCalledTimes(1);
});

it('says nothing about a failed session read where there is nothing to press', async () => {
  vi.mocked(getMe).mockRejectedValue(new ApiError(500, 'internal_error', 'boom'));
  renderPanel({ isFull: true });
  await act(() => vi.mocked(getMe).mock.results[0].value.catch(() => {})); // the session read has failed
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});

it('cancels the pending request with its id from GET /api/me', async () => {
  vi.mocked(getMe).mockResolvedValue(signedIn([PENDING]));
  vi.mocked(cancelJoinRequest).mockImplementation(async () => {
    vi.mocked(getMe).mockResolvedValue(signedIn());
  });
  renderPanel();
  expect(await screen.findByText(i18n.t('team.join.pendingText'))).toBeInTheDocument();

  await userEvent.click(screen.getByRole('button', { name: 'CANCEL REQUEST' }));

  expect(cancelJoinRequest).toHaveBeenCalledWith('jr1');
  expect(await screen.findByRole('button', { name: 'REQUEST TO JOIN →' })).toHaveFocus();
});

it('still shows a pending request on a team that filled up, so it can be cancelled', async () => {
  vi.mocked(getMe).mockResolvedValue(signedIn([PENDING]));
  renderPanel({ isFull: true });
  expect(await screen.findByRole('button', { name: 'CANCEL REQUEST' })).toBeInTheDocument();
});

it('shows a failed cancel and refreshes, since the leader may have answered meanwhile', async () => {
  vi.mocked(getMe).mockResolvedValue(signedIn([PENDING]));
  vi.mocked(cancelJoinRequest).mockImplementation(async () => {
    vi.mocked(getMe).mockResolvedValue(signedIn());
    throw new ApiError(409, 'request_not_pending', 'answered');
  });
  renderPanel();

  await userEvent.click(await screen.findByRole('button', { name: 'CANCEL REQUEST' }));

  expect(await screen.findByRole('alert')).toHaveTextContent(i18n.t('errors.request_not_pending'));
  expect(screen.getByRole('button', { name: 'REQUEST TO JOIN →' })).toBeInTheDocument();
});

it('links an incomplete profile to the account page', async () => {
  vi.mocked(requestToJoin).mockRejectedValue(new ApiError(409, 'profile_incomplete', 'profile'));
  renderPanel();

  await userEvent.click(await screen.findByRole('button', { name: 'REQUEST TO JOIN →' }));

  expect(await screen.findByRole('alert')).toHaveTextContent(i18n.t('errors.profile_incomplete'));
  expect(screen.getByRole('link', { name: 'COMPLETE YOUR PROFILE →' })).toHaveAttribute('href', '/account');
});

it('links to the person’s own team when they are already in one', async () => {
  vi.mocked(requestToJoin).mockRejectedValue(new ApiError(409, 'already_in_team', 'in a team'));
  renderPanel();
  await screen.findByRole('button', { name: 'REQUEST TO JOIN →' });
  vi.mocked(getMe).mockResolvedValue({ ...signedIn(), team: { id: 't2', name: 'Mine' } });

  await userEvent.click(screen.getByRole('button', { name: 'REQUEST TO JOIN →' }));

  expect(await screen.findByRole('alert')).toHaveTextContent(i18n.t('errors.already_in_team'));
  expect(screen.getByRole('link', { name: 'OPEN MY TEAM →' })).toHaveAttribute('href', '/teams/t2');
  expect(screen.queryByRole('button', { name: 'REQUEST TO JOIN →' })).not.toBeInTheDocument();
});

it('links to all teams when the team is gone', async () => {
  vi.mocked(requestToJoin).mockRejectedValue(new ApiError(404, 'not_found', 'gone'));
  renderPanel();

  await userEvent.click(await screen.findByRole('button', { name: 'REQUEST TO JOIN →' }));

  expect(await screen.findByRole('alert')).toHaveTextContent(i18n.t('errors.not_found'));
  expect(screen.getByRole('link', { name: 'ALL TEAMS →' })).toHaveAttribute('href', '/teams');
});

it('sends nothing for an account another tab signed in as since the page was shown', async () => {
  renderPanel();
  await screen.findByRole('button', { name: 'REQUEST TO JOIN →' });
  vi.mocked(getMe).mockResolvedValue(signedIn([], BO));

  await userEvent.click(screen.getByRole('button', { name: 'REQUEST TO JOIN →' }));

  expect(await screen.findByRole('alert')).toHaveTextContent(i18n.t('errors.account_changed'));
  expect(requestToJoin).not.toHaveBeenCalled();
});

it('cancels nothing for an account another tab signed in as since the page was shown', async () => {
  vi.mocked(getMe).mockResolvedValue(signedIn([PENDING]));
  renderPanel();
  await screen.findByRole('button', { name: 'CANCEL REQUEST' });
  vi.mocked(getMe).mockResolvedValue(signedIn([], BO));

  await userEvent.click(screen.getByRole('button', { name: 'CANCEL REQUEST' }));

  expect(await screen.findByRole('alert')).toHaveTextContent(i18n.t('errors.account_changed'));
  expect(cancelJoinRequest).not.toHaveBeenCalled();
  expect(screen.getByRole('button', { name: 'REQUEST TO JOIN →' })).toBeInTheDocument(); // Bo's own state
});

it('asks a visitor to sign in', async () => {
  vi.mocked(getMe).mockResolvedValue(SIGNED_OUT);
  renderPanel();
  expect(await screen.findByRole('link', { name: 'SIGN IN TO JOIN →' })).toHaveAttribute('href', '/#register');
});

it('offers nothing to someone already in a team', async () => {
  vi.mocked(getMe).mockResolvedValue({ ...signedIn(), team: { id: 't2' } });
  renderPanel();
  await act(() => vi.mocked(getMe).mock.results[0].value); // the session has loaded
  expect(screen.queryByRole('button')).not.toBeInTheDocument();
  expect(screen.queryByRole('link')).not.toBeInTheDocument();
});

it('ignores a tap on an open spot while the session is still loading', async () => {
  let finishLoading;
  vi.mocked(getMe).mockReturnValue(new Promise((resolve) => (finishLoading = resolve)));
  function OpenSpot() {
    const join = useJoinRequest('t1');
    return (
      <>
        <button type="button" onClick={join.send}>spot</button>
        <JoinRequestPanel join={join} isFull={false} />
      </>
    );
  }
  render(
    <SessionProvider>
      <MemoryRouter>
        <OpenSpot />
      </MemoryRouter>
    </SessionProvider>,
  );

  await userEvent.click(screen.getByRole('button', { name: 'spot' }));
  await act(() => finishLoading(signedIn()));

  expect(await screen.findByRole('button', { name: 'REQUEST TO JOIN →' })).toBeInTheDocument();
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});
