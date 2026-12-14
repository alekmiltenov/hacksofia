import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { getMe } from '../../api/hackathonApi.js';
import { ApiError } from '../../api/client.js';
import { answerJoinRequest, invite, leaveTeam, listInvitations, listJoinRequests, listTeamlessPeople, updateTeam } from '../../api/teamApi.js';
import { SessionProvider } from '../../hooks/useSession.jsx';
import i18n from '../../i18n/i18n.js';
import { ToastProvider } from '../../ui/Toast.jsx';
import TeamTools from './TeamTools.jsx';

vi.mock('../../api/hackathonApi.js', () => ({ getMe: vi.fn() }));
vi.mock('../../api/teamApi.js', () => ({
  answerJoinRequest: vi.fn(),
  cancelInvitation: vi.fn(),
  invite: vi.fn(),
  leaveTeam: vi.fn(),
  listInvitations: vi.fn(),
  listJoinRequests: vi.fn(),
  listTeamlessPeople: vi.fn(),
  updateTeam: vi.fn(),
}));

const person = (id, name) => ({ id, name, role: '', handle: '', bio: '', school: 'SMG', grade: '11', skills: ['frontend'], lookingForTeam: false });
const TEAM = {
  id: 't1',
  name: 'Rakia',
  track: null,
  pitch: '',
  project: { title: null, description: null, repoUrl: null, websiteUrl: null },
  stack: ['React'],
  members: [{ ...person('leader', 'Lea'), isLeader: true }, { ...person('member', 'Mo'), isLeader: false }],
  openRoles: [],
  size: 5,
};
const signedIn = (userId, team) => ({ user: { id: userId, name: 'X' }, team, joinRequests: [], invitations: [] });

function renderTools(me, onChange = vi.fn()) {
  vi.mocked(getMe).mockResolvedValue(me);
  render(
    <SessionProvider>
      <MemoryRouter>
        <ToastProvider>
          <TeamTools team={TEAM} onChange={onChange} />
        </ToastProvider>
      </MemoryRouter>
    </SessionProvider>,
  );
  return onChange;
}

const heading = (name) => screen.queryByRole('heading', { name });

beforeAll(() => i18n.changeLanguage('en'));

beforeEach(() => {
  vi.mocked(getMe).mockReset();
  vi.mocked(listJoinRequests).mockReset().mockResolvedValue([]);
  vi.mocked(listInvitations).mockReset().mockResolvedValue([]);
  vi.mocked(listTeamlessPeople).mockReset().mockResolvedValue([]);
  vi.mocked(answerJoinRequest).mockReset().mockResolvedValue(undefined);
  vi.mocked(invite).mockReset().mockResolvedValue(undefined);
  vi.mocked(leaveTeam).mockReset().mockResolvedValue(undefined);
  vi.mocked(updateTeam).mockReset().mockResolvedValue(TEAM);
});

it('shows nothing to visitors or to people from other teams', async () => {
  renderTools({ user: null, team: null, joinRequests: [], invitations: [] });
  await vi.waitFor(() => expect(getMe).toHaveBeenCalled());
  expect(heading('Project')).not.toBeInTheDocument();

  renderTools(signedIn('someone', { ...TEAM, id: 't2' }));
  await vi.waitFor(() => expect(getMe).toHaveBeenCalledTimes(2));
  expect(heading('Project')).not.toBeInTheDocument();
});

it('gives a member the project and leave tools, but not the leader tools', async () => {
  renderTools(signedIn('member', TEAM));
  expect(await screen.findByRole('heading', { name: 'Project' })).toBeInTheDocument();
  expect(heading('Leave the team')).toBeInTheDocument();
  expect(heading('Join requests')).not.toBeInTheDocument();
  expect(heading('Invite people')).not.toBeInTheDocument();
  expect(listJoinRequests).not.toHaveBeenCalled();
});

it('gives the leader the join requests and invitations too', async () => {
  renderTools(signedIn('leader', TEAM));
  expect(await screen.findByRole('heading', { name: 'Join requests' })).toBeInTheDocument();
  expect(heading('Invite people')).toBeInTheDocument();
  expect(await screen.findByText('No pending requests.')).toBeInTheDocument();
});

it('saves the project and shows the server’s field errors next to the inputs', async () => {
  const user = userEvent.setup();
  renderTools(signedIn('member', TEAM));
  await user.type(await screen.findByLabelText('Project title'), 'Bus tracker');
  await user.type(screen.getByLabelText('Stack'), ', Go');
  vi.mocked(updateTeam).mockRejectedValueOnce(
    new ApiError(400, 'validation_failed', 'invalid', { repoUrl: 'invalid', 'stack.1': 'too_long' }),
  );
  await user.click(screen.getByRole('button', { name: 'SAVE PROJECT' }));

  expect(updateTeam).toHaveBeenCalledWith('t1', {
    projectTitle: 'Bus tracker',
    projectDescription: null,
    repoUrl: null,
    websiteUrl: null,
    stack: ['React', 'Go'],
    openRoles: [],
  });
  expect(await screen.findByLabelText('GitHub repo')).toHaveAccessibleDescription(/Not a valid value\./);
  expect(screen.getByLabelText('Stack')).toHaveAccessibleDescription(/Too long\./);
});

it('explains leader_must_transfer when the leader of a bigger team tries to leave', async () => {
  const user = userEvent.setup();
  vi.mocked(leaveTeam).mockRejectedValue(new ApiError(409, 'leader_must_transfer', 'transfer'));
  renderTools(signedIn('leader', TEAM));
  await user.click(await screen.findByRole('button', { name: 'LEAVE TEAM' }));
  await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'LEAVE' }));

  expect(leaveTeam).toHaveBeenCalledWith('t1');
  expect(await screen.findByText('Hand over the team first')).toBeInTheDocument();
});

it('accepts a join request, and says so when the team is already full', async () => {
  const user = userEvent.setup();
  vi.mocked(listJoinRequests).mockResolvedValue([{ id: 'r1', createdAt: '2027-01-01T10:00:00Z', user: person('new', 'Nia') }]);
  const onChange = renderTools(signedIn('leader', TEAM));
  await user.click(await screen.findByRole('button', { name: 'ACCEPT' }));
  expect(answerJoinRequest).toHaveBeenCalledWith('r1', 'accept');
  await vi.waitFor(() => expect(onChange).toHaveBeenCalled());

  vi.mocked(answerJoinRequest).mockRejectedValueOnce(new ApiError(409, 'team_full', 'full'));
  await user.click(screen.getByRole('button', { name: 'ACCEPT' }));
  expect(await screen.findByText('This team is already full.')).toBeInTheDocument();
});

it('invites a teamless participant and explains a pending invitation', async () => {
  const user = userEvent.setup();
  vi.mocked(listTeamlessPeople).mockResolvedValue([{ ...person('free', 'Fea'), lookingForTeam: true }]);
  vi.mocked(invite).mockRejectedValueOnce(new ApiError(409, 'invitation_already_pending', 'pending'));
  renderTools(signedIn('leader', TEAM));
  await user.selectOptions(await screen.findByLabelText('Participant without a team'), 'free');
  await user.click(screen.getByRole('button', { name: 'INVITE' }));

  expect(invite).toHaveBeenCalledWith('t1', 'free');
  expect(await screen.findByText('This person already has a pending invitation from the team.')).toBeInTheDocument();
});
