import { act, cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { getEventSettings, getMe, getMentors, getTeam, getTracks, listPeopleLookingForTeam } from '../../api/hackathonApi.js';
import { ApiError } from '../../api/client.js';
import { answerJoinRequest, cancelInvitation, invite, leaveTeam, listInvitations, listJoinRequests, updateTeam } from '../../api/teamApi.js';
import { SessionProvider, useSession } from '../../hooks/useSession.jsx';
import i18n from '../../i18n/i18n.js';
import { ToastProvider } from '../../ui/Toast.jsx';
import TeamTools from './TeamTools.jsx';

vi.mock('../../api/hackathonApi.js', () => ({
  getEventSettings: vi.fn(),
  getMe: vi.fn(),
  getMentors: vi.fn(),
  getTeam: vi.fn(),
  getTracks: vi.fn(),
  listPeopleLookingForTeam: vi.fn(),
}));
vi.mock('../../api/teamApi.js', () => ({
  answerJoinRequest: vi.fn(),
  cancelInvitation: vi.fn(),
  invite: vi.fn(),
  leaveTeam: vi.fn(),
  listInvitations: vi.fn(),
  listJoinRequests: vi.fn(),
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

// Shows once the session is known, so a test can check what the tools render for it
function SessionReady() {
  return useSession().isLoading ? null : <p>session ready</p>;
}

function renderTools(me, onChange = vi.fn()) {
  vi.mocked(getMe).mockResolvedValue(me);
  render(
    <SessionProvider>
      <MemoryRouter>
        <ToastProvider>
          <SessionReady />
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
  vi.mocked(getTeam).mockReset().mockResolvedValue(TEAM);
  vi.mocked(cancelInvitation).mockReset().mockResolvedValue(undefined);
  vi.mocked(getTracks).mockReset().mockResolvedValue([]);
  vi.mocked(getEventSettings).mockReset().mockResolvedValue({ mentorSelectionOpensAt: null });
  vi.mocked(getMentors).mockReset().mockResolvedValue([]);
  vi.mocked(listJoinRequests).mockReset().mockResolvedValue([]);
  vi.mocked(listInvitations).mockReset().mockResolvedValue([]);
  vi.mocked(listPeopleLookingForTeam).mockReset().mockResolvedValue([]);
  vi.mocked(answerJoinRequest).mockReset().mockResolvedValue(undefined);
  vi.mocked(invite).mockReset().mockResolvedValue(undefined);
  vi.mocked(leaveTeam).mockReset().mockResolvedValue(undefined);
  vi.mocked(updateTeam).mockReset().mockResolvedValue(TEAM);
});

it('shows nothing to visitors or to people from other teams', async () => {
  renderTools({ user: null, team: null, joinRequests: [], invitations: [] });
  await screen.findByText('session ready');
  expect(heading('Project')).not.toBeInTheDocument();
  cleanup();

  renderTools(signedIn('someone', { ...TEAM, id: 't2' }));
  await screen.findByText('session ready');
  expect(heading('Project')).not.toBeInTheDocument();
  expect(heading('Leave the team')).not.toBeInTheDocument();
});

it('gives a member the project and leave tools, but not the leader tools', async () => {
  renderTools(signedIn('member', TEAM));
  const project = await screen.findByRole('region', { name: 'Project' });
  expect(within(project).getByText('PUBLIC · ANY MEMBER CAN EDIT')).toBeInTheDocument(); // the project is public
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

  expect(updateTeam).toHaveBeenCalledWith('t1', { projectTitle: 'Bus tracker', stack: ['React', 'Go'] });
  expect(await screen.findByLabelText('GitHub repo')).toHaveAccessibleDescription(/This isn’t filled in correctly\./);
  expect(screen.getByLabelText('Stack')).toHaveAccessibleDescription(/Too long\./);
  // The general error sits by the Save button, where a phone user is looking
  const alert = screen.getByRole('alert');
  expect(screen.getByLabelText('Description').compareDocumentPosition(alert) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
});

it('sends only the changed fields, so a teammate’s newer edit survives, and shows the saved team', async () => {
  const user = userEvent.setup();
  const saved = { ...TEAM, project: { ...TEAM.project, title: 'Bus tracker', description: 'Written by Mo meanwhile' } };
  vi.mocked(updateTeam).mockResolvedValue(saved);
  const onChange = renderTools(signedIn('leader', TEAM));
  await user.type(await screen.findByLabelText('Project title'), 'Bus tracker');
  await user.click(screen.getByRole('button', { name: 'SAVE PROJECT' }));

  expect(updateTeam).toHaveBeenCalledWith('t1', { projectTitle: 'Bus tracker' });
  expect(await screen.findByText('Project saved.')).toBeInTheDocument();
  expect(screen.getByLabelText('Description')).toHaveValue('Written by Mo meanwhile');
  await vi.waitFor(() => expect(onChange).toHaveBeenCalled());

  await user.click(screen.getByRole('button', { name: 'SAVE PROJECT' }));
  expect(await screen.findByText('Nothing changed, so there was nothing to save.')).toBeInTheDocument();
  expect(updateTeam).toHaveBeenCalledTimes(1);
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

  vi.mocked(answerJoinRequest).mockRejectedValueOnce(new ApiError(409, 'already_in_team', 'taken'));
  await user.click(screen.getByRole('button', { name: 'ACCEPT' }));
  expect(await screen.findByText('This person is already in a team. Choose someone else.')).toBeInTheDocument();

  vi.mocked(answerJoinRequest).mockRejectedValueOnce(new ApiError(409, 'profile_incomplete', 'profile'));
  await user.click(screen.getByRole('button', { name: 'ACCEPT' }));
  expect(await screen.findByText(/^This person’s profile isn’t complete yet/)).toBeInTheDocument();
});

it('invites a teamless participant and explains a pending invitation', async () => {
  const user = userEvent.setup();
  vi.mocked(listPeopleLookingForTeam).mockResolvedValue([{ ...person('free', 'Fea'), lookingForTeam: true }]);
  vi.mocked(invite).mockRejectedValueOnce(new ApiError(409, 'invitation_already_pending', 'pending'));
  renderTools(signedIn('leader', TEAM));
  await user.selectOptions(await screen.findByLabelText('Participant without a team'), 'free');
  await user.click(screen.getByRole('button', { name: 'INVITE' }));

  expect(invite).toHaveBeenCalledWith('t1', 'free');
  expect(await screen.findByText('This person already has a pending invitation from the team. Wait for their answer.')).toBeInTheDocument();
});

it('lets a member leave', async () => {
  const user = userEvent.setup();
  renderTools(signedIn('member', TEAM));
  await user.click(await screen.findByRole('button', { name: 'LEAVE TEAM' }));
  const dialog = await screen.findByRole('alertdialog');
  expect(within(dialog).getByText('To come back, you’ll need an invitation or the leader’s OK.')).toBeInTheDocument();
  // The others could still leave while the dialog is open
  expect(within(dialog).getByText('If everyone else has left by the time you confirm, leaving deletes the team and its project.')).toBeInTheDocument();
  await user.click(within(dialog).getByRole('button', { name: 'LEAVE' }));

  expect(leaveTeam).toHaveBeenCalledWith('t1');
  expect(await screen.findByText('You left the team.')).toBeInTheDocument();
  await vi.waitFor(() => expect(getMe).toHaveBeenCalledTimes(2)); // on load, and again after leaving
});

it('warns the leader that leaving deletes the team when the others left after the page loaded', async () => {
  const user = userEvent.setup();
  vi.mocked(getTeam)
    .mockResolvedValueOnce({ ...TEAM, members: [TEAM.members[0]] }) // the page still shows Mo
    .mockRejectedValue(new ApiError(404, 'not_found', 'gone')); // after leaving
  renderTools(signedIn('leader', TEAM));
  await user.click(await screen.findByRole('button', { name: 'LEAVE TEAM' }));
  const dialog = await screen.findByRole('alertdialog');

  expect(getTeam).toHaveBeenCalledWith('t1');
  expect(within(dialog).getByText('You are the only member, so leaving deletes the team and its project.')).toBeInTheDocument();
  await user.click(within(dialog).getByRole('button', { name: 'LEAVE' }));
  expect(await screen.findByText('You left, and the team was deleted.')).toBeInTheDocument();
});

it('warns a member who has since become the only member and leader that leaving deletes the team', async () => {
  const user = userEvent.setup();
  // The page shows Lea leading; since then she handed over to Mo and left
  vi.mocked(getTeam).mockResolvedValue({ ...TEAM, members: [{ ...TEAM.members[1], isLeader: true }] });
  renderTools(signedIn('member', TEAM));
  await user.click(await screen.findByRole('button', { name: 'LEAVE TEAM' }));
  const dialog = await screen.findByRole('alertdialog');

  expect(within(dialog).getByText('You are the only member, so leaving deletes the team and its project.')).toBeInTheDocument();
  expect(within(dialog).queryByText('To come back, you’ll need an invitation or the leader’s OK.')).not.toBeInTheDocument();
});

it('says the team was deleted when the others left while the leave dialog was open', async () => {
  const user = userEvent.setup();
  vi.mocked(getTeam).mockResolvedValueOnce(TEAM).mockRejectedValue(new ApiError(404, 'not_found', 'gone'));
  renderTools(signedIn('leader', TEAM));
  await user.click(await screen.findByRole('button', { name: 'LEAVE TEAM' }));
  await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'LEAVE' }));

  expect(await screen.findByText('You left, and the team was deleted.')).toBeInTheDocument();
});

it('keeps what was typed while the project was being saved', async () => {
  const user = userEvent.setup();
  let finish;
  vi.mocked(updateTeam).mockReturnValue(new Promise((resolve) => (finish = resolve)));
  renderTools(signedIn('member', TEAM));
  await user.type(await screen.findByLabelText('Project title'), 'Bus tracker');
  await user.click(screen.getByRole('button', { name: 'SAVE PROJECT' }));
  await user.type(screen.getByLabelText('Description'), 'Typed while saving');
  finish({ ...TEAM, project: { ...TEAM.project, title: 'Bus tracker' } });

  expect(await screen.findByText('Project saved.')).toBeInTheDocument();
  expect(screen.getByLabelText('Project title')).toHaveValue('Bus tracker');
  expect(screen.getByLabelText('Description')).toHaveValue('Typed while saving');
  vi.mocked(updateTeam).mockResolvedValue(TEAM);
  await user.click(screen.getByRole('button', { name: 'SAVE PROJECT' }));
  expect(updateTeam).toHaveBeenLastCalledWith('t1', { projectDescription: 'Typed while saving' });
});

it('keeps what was typed while the team name was being saved', async () => {
  const user = userEvent.setup();
  let finish;
  vi.mocked(updateTeam).mockReturnValue(new Promise((resolve) => (finish = resolve)));
  renderTools(signedIn('leader', TEAM));
  const name = await screen.findByLabelText('Team name');
  await user.clear(name);
  await user.type(name, 'Rakia 2');
  await user.click(screen.getByRole('button', { name: 'SAVE SETTINGS' }));
  await user.type(name, '0');
  finish({ ...TEAM, name: 'Rakia 2' });

  expect(await screen.findByText('Team settings saved.')).toBeInTheDocument();
  expect(name).toHaveValue('Rakia 20');
});

it('keeps what was typed in the project and team settings when the tab is shown again', async () => {
  const user = userEvent.setup();
  renderTools(signedIn('leader', TEAM));
  await user.type(await screen.findByLabelText('Project title'), 'Bus tracker');
  await user.type(screen.getByLabelText('Team name'), ' 2');

  await act(async () => document.dispatchEvent(new Event('visibilitychange')));

  expect(getMe).toHaveBeenCalledTimes(2);
  expect(screen.getByLabelText('Project title')).toHaveValue('Bus tracker');
  expect(screen.getByLabelText('Team name')).toHaveValue('Rakia 2');
});

it('declines a join request with the spinner on DECLINE, keeping focus and ignoring other clicks meanwhile', async () => {
  const user = userEvent.setup();
  let finish;
  vi.mocked(answerJoinRequest).mockReturnValue(new Promise((resolve) => (finish = resolve)));
  vi.mocked(listJoinRequests).mockResolvedValue([{ id: 'r1', createdAt: '2027-01-01T10:00:00Z', user: person('new', 'Nia') }]);
  const onChange = renderTools(signedIn('leader', TEAM));
  const actions = await screen.findByRole('group', { name: 'Nia' });
  const decline = within(actions).getByRole('button', { name: 'DECLINE' });
  const accept = within(actions).getByRole('button', { name: 'ACCEPT' });
  await user.click(decline);

  expect(answerJoinRequest).toHaveBeenCalledWith('r1', 'decline');
  expect(decline).toHaveAttribute('aria-busy', 'true');
  expect(accept).not.toHaveAttribute('aria-busy');
  expect(decline).toHaveFocus();
  await user.click(accept);
  expect(answerJoinRequest).toHaveBeenCalledTimes(1);

  finish();
  await vi.waitFor(() => expect(listJoinRequests).toHaveBeenCalledTimes(2));
  expect(onChange).not.toHaveBeenCalled(); // declining doesn't change the team
});

it('cancels a pending invitation', async () => {
  const user = userEvent.setup();
  vi.mocked(listInvitations).mockResolvedValue([{ id: 'i1', createdAt: '2027-01-01T10:00:00Z', user: person('inv', 'Ina') }]);
  renderTools(signedIn('leader', TEAM));
  const actions = await screen.findByRole('group', { name: 'Ina' });
  await user.click(within(actions).getByRole('button', { name: 'CANCEL INVITATION' }));

  expect(cancelInvitation).toHaveBeenCalledWith('i1');
  await vi.waitFor(() => expect(listInvitations).toHaveBeenCalledTimes(2));
});

it('does one invitation action at a time, so INVITE can’t be sent twice', async () => {
  const user = userEvent.setup();
  vi.mocked(invite).mockReturnValue(new Promise(() => {})); // still being sent
  vi.mocked(listInvitations).mockResolvedValue([{ id: 'i1', createdAt: '2027-01-01T10:00:00Z', user: person('inv', 'Ina') }]);
  vi.mocked(listPeopleLookingForTeam).mockResolvedValue([{ ...person('free', 'Fea'), lookingForTeam: true }]);
  renderTools(signedIn('leader', TEAM));
  await user.selectOptions(await screen.findByLabelText('Participant without a team'), 'free');
  await user.click(screen.getByRole('button', { name: 'INVITE' }));
  await user.click(within(screen.getByRole('group', { name: 'Ina' })).getByRole('button', { name: 'CANCEL INVITATION' }));
  await user.click(screen.getByRole('button', { name: 'INVITE' }));

  expect(invite).toHaveBeenCalledTimes(1);
  expect(cancelInvitation).not.toHaveBeenCalled();
});

it('says so, and disables the picker, once everyone without a team is invited', async () => {
  vi.mocked(listInvitations).mockResolvedValue([{ id: 'i1', createdAt: '2027-01-01T10:00:00Z', user: person('inv', 'Ina') }]);
  vi.mocked(listPeopleLookingForTeam).mockResolvedValue([{ ...person('inv', 'Ina'), lookingForTeam: true }]);
  renderTools(signedIn('leader', TEAM));

  expect(await screen.findByLabelText('Participant without a team')).toBeDisabled();
  expect(screen.getByText(/Everyone without a team is already invited/)).toBeInTheDocument();
});

it('lists people by name with their school, and forgets a pick who has since joined a team', async () => {
  const user = userEvent.setup();
  const boris = { ...person('boris', 'Boris'), lookingForTeam: true };
  const ani = { ...person('ani', 'Ani'), school: 'NPMG', lookingForTeam: true };
  vi.mocked(listPeopleLookingForTeam).mockResolvedValueOnce([boris, ani]).mockResolvedValue([boris]);
  vi.mocked(invite).mockRejectedValueOnce(new ApiError(409, 'already_in_team', 'taken'));
  renderTools(signedIn('leader', TEAM));
  const picker = await screen.findByLabelText('Participant without a team');
  expect(within(picker).getAllByRole('option').map((option) => option.textContent).slice(1)).toEqual(['Ani · NPMG', 'Boris · SMG']);
  await user.selectOptions(picker, 'ani');
  await user.click(screen.getByRole('button', { name: 'INVITE' }));

  expect(invite).toHaveBeenCalledWith('t1', 'ani');
  expect(await screen.findByText('This person is already in a team. Choose someone else.')).toBeInTheDocument();
  await vi.waitFor(() => expect(within(picker).queryByRole('option', { name: 'Ani · NPMG' })).not.toBeInTheDocument());
  expect(picker).toHaveValue('');
  expect(screen.getByRole('button', { name: 'INVITE' })).toBeDisabled();
});
