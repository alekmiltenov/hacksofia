import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { getEventSettings, getMe, getMentors, getTeam, getTracks, listPeopleLookingForTeam } from '../../api/hackathonApi.js';
import { ApiError } from '../../api/client.js';
import {
  answerJoinRequest,
  cancelInvitation,
  deleteTeam,
  handOver,
  invite,
  leaveTeam,
  listInvitations,
  listJoinRequests,
  pickMentor,
  removeMember,
  resetInviteLink,
  updateTeam,
} from '../../api/teamApi.js';
import { useApi } from '../../hooks/useApi.js';
import { SessionProvider, useSession } from '../../hooks/useSession.jsx';
import { errorMessage } from '../../i18n/format.js';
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
  deleteTeam: vi.fn(),
  handOver: vi.fn(),
  invite: vi.fn(),
  leaveTeam: vi.fn(),
  listInvitations: vi.fn(),
  listJoinRequests: vi.fn(),
  pickMentor: vi.fn(),
  removeMember: vi.fn(),
  resetInviteLink: vi.fn(),
  updateTeam: vi.fn(),
}));

const person = (id, name) => ({ id, name, role: '', handle: '', bio: '', school: 'SMG', grade: '11', skills: [], lookingForTeam: false });
const TEAM = {
  id: 't1',
  name: 'Rakia',
  track: null,
  pitch: '',
  project: { title: null, description: null, repoUrl: null, websiteUrl: null },
  stack: [],
  members: [{ ...person('leader', 'Lea'), isLeader: true }, { ...person('member', 'Mo'), isLeader: false }],
  openRoles: [],
  size: 5,
  targetSize: null,
  mentor: null,
};
const MENTOR = { id: 'm1', name: 'Vera', company: 'Acme', expertiseBg: 'Бекенд', expertiseEn: 'Backend', contact: null, freeSpots: 1 };
const PAST = '2020-01-01T10:00:00Z';
const signedIn = (userId, team = TEAM) => ({ user: { id: userId, name: 'X' }, team: { ...team, inviteToken: 'tok123' }, joinRequests: [], invitations: [] });
const HANDED_OVER = { ...TEAM, members: [{ ...TEAM.members[0], isLeader: false }, { ...TEAM.members[1], isLeader: true }] };

// Like the team page: the tools' onChange loads the team again
function Page() {
  const { data: team, reload } = useApi(() => getTeam('t1'), []);
  return team && <TeamTools team={team} onChange={reload} />;
}

function SessionTeam() {
  const { team, isLoading } = useSession();
  return !isLoading && <p>{`My team: ${team?.name ?? 'none'}`}</p>;
}

function renderTools(me, team = TEAM) {
  vi.mocked(getMe).mockResolvedValue(me);
  vi.mocked(getTeam).mockResolvedValue(team);
  render(
    <SessionProvider>
      <MemoryRouter initialEntries={['/teams/t1']}>
        <ToastProvider>
          <SessionTeam />
          <main>
            <Routes>
              <Route path="/teams/t1" element={<Page />} />
              <Route path="/teams" element={<h1>All teams</h1>} />
            </Routes>
          </main>
        </ToastProvider>
      </MemoryRouter>
    </SessionProvider>,
  );
}

const heading = (name) => screen.queryByRole('heading', { name });
const confirm = (name) => within(screen.getByRole('alertdialog')).getByRole('button', { name });
// Focus is on the part of the page that holds `element`, not lost to the body
const expectFocusNear = (element) => expect(document.activeElement).toSatisfy((el) => el !== document.body && el.contains(element));

beforeAll(() => i18n.changeLanguage('en'));

beforeEach(() => {
  vi.mocked(getTracks).mockReset().mockResolvedValue([]);
  vi.mocked(getTeam).mockReset();
  vi.mocked(getEventSettings).mockReset().mockResolvedValue({ mentorSelectionOpensAt: PAST });
  vi.mocked(getMentors).mockReset().mockResolvedValue([MENTOR]);
  for (const list of [listInvitations, listJoinRequests, listPeopleLookingForTeam]) vi.mocked(list).mockReset().mockResolvedValue([]);
  for (const call of [answerJoinRequest, cancelInvitation, deleteTeam, handOver, invite, leaveTeam, pickMentor, removeMember, resetInviteLink]) {
    vi.mocked(call).mockReset().mockResolvedValue(undefined);
  }
  vi.mocked(updateTeam).mockReset().mockResolvedValue(TEAM);
});

afterEach(() => vi.useRealTimers());

it('hides the leader tools from members, who only see who picks the mentor', async () => {
  renderTools(signedIn('member'));
  expect(await screen.findByRole('heading', { name: 'Project' })).toBeInTheDocument(); // the session has loaded
  for (const name of ['Team settings', 'Members', 'Invite link', 'Delete the team']) expect(heading(name)).not.toBeInTheDocument();
  expect(screen.getByText(/Your leader picks one/)).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /^Pick / })).not.toBeInTheDocument();
  expect(getMentors).not.toHaveBeenCalled();
});

it('gives the leader the settings, members, invite link, mentor and delete tools', async () => {
  renderTools(signedIn('leader'));
  expect(await screen.findByRole('heading', { name: 'Team settings' })).toBeInTheDocument();
  for (const name of ['Members', 'Invite link', 'Mentor', 'Delete the team']) expect(heading(name)).toBeInTheDocument();
  expect(screen.getByLabelText('Your team’s link')).toHaveValue(`${window.location.origin}/join/tok123`);
});

it('sends only the changed settings and shows team_name_taken next to the name', async () => {
  const user = userEvent.setup();
  vi.mocked(getTracks).mockResolvedValue([{ id: 'ai', nameBg: 'ИИ', nameEn: 'AI' }]);
  vi.mocked(updateTeam).mockRejectedValueOnce(new ApiError(409, 'team_name_taken', 'taken'));
  renderTools(signedIn('leader'));
  const name = await screen.findByLabelText('Team name');
  await user.clear(name);
  await user.type(name, 'Boza');
  await user.selectOptions(await screen.findByLabelText('Track'), 'ai');
  await user.click(screen.getByRole('button', { name: 'SAVE SETTINGS' }));

  expect(updateTeam).toHaveBeenCalledWith('t1', { name: 'Boza', trackId: 'ai' });
  expect(await screen.findByLabelText('Team name')).toHaveAccessibleDescription(/Another team already uses this name\./);
  expect(screen.getByRole('alert')).toHaveTextContent('Another team already uses this name. Choose a different one.'); // announced
});

it('clears the track and the size with null, and saves nothing when nothing changed', async () => {
  const user = userEvent.setup();
  vi.mocked(getTracks).mockResolvedValue([{ id: 'ai', nameBg: 'ИИ', nameEn: 'AI' }]);
  const team = { ...TEAM, track: { id: 'ai', nameBg: 'ИИ', nameEn: 'AI' }, targetSize: 4 };
  renderTools(signedIn('leader', team), team);
  await user.selectOptions(await screen.findByLabelText('Track'), '');
  await user.selectOptions(screen.getByLabelText('Team size you want'), '');
  await user.click(screen.getByRole('button', { name: 'SAVE SETTINGS' }));
  expect(updateTeam).toHaveBeenCalledWith('t1', { trackId: null, targetSize: null });

  await user.click(await screen.findByRole('button', { name: 'SAVE SETTINGS' }));
  expect(await screen.findByText('Nothing changed, so there was nothing to save.')).toBeInTheDocument();
  expect(updateTeam).toHaveBeenCalledTimes(1);
});

it('reloads the team when a settings save is forbidden, so the leader tools can go away', async () => {
  const user = userEvent.setup();
  vi.mocked(updateTeam).mockRejectedValueOnce(new ApiError(403, 'forbidden', 'no'));
  renderTools(signedIn('leader'));
  await user.type(await screen.findByLabelText('Team name'), 'X');
  vi.mocked(getMe).mockResolvedValue(signedIn('leader', HANDED_OVER));
  vi.mocked(getTeam).mockResolvedValue(HANDED_OVER);
  await user.click(screen.getByRole('button', { name: 'SAVE SETTINGS' }));
  expect(await screen.findByText('You don’t have permission to do this. Reload the page. If you think this is a mistake, write to the organizers.')).toBeInTheDocument();
  await vi.waitFor(() => expect(heading('Team settings')).not.toBeInTheDocument());
});

it.each([
  ['a server error', new ApiError(500, 'internal_error', 'oops')],
  ['a dropped connection', new TypeError('Failed to fetch')],
])('keeps the typed settings after %s', async (_, failure) => {
  const user = userEvent.setup();
  vi.mocked(updateTeam).mockRejectedValueOnce(failure);
  renderTools(signedIn('leader'));
  const name = await screen.findByLabelText('Team name');
  await user.type(name, 'X');
  await user.click(screen.getByRole('button', { name: 'SAVE SETTINGS' }));
  expect(await screen.findByText(errorMessage(failure.code))).toBeInTheDocument();
  await vi.waitFor(() => expect(getTeam).toHaveBeenCalledTimes(2)); // the team has loaded again
  expect(name).toHaveValue('RakiaX');
});

it('asks before removing a member or handing the team over', async () => {
  const user = userEvent.setup();
  renderTools(signedIn('leader'));
  await user.click(await screen.findByRole('button', { name: 'Remove Mo from the team' }));
  expect(removeMember).not.toHaveBeenCalled();
  await user.click(confirm('REMOVE'));
  expect(removeMember).toHaveBeenCalledWith('t1', 'member');

  vi.mocked(handOver).mockRejectedValueOnce(new ApiError(404, 'not_found', 'gone'));
  await user.click(screen.getByRole('button', { name: 'Make Mo the leader' }));
  await user.click(confirm('MAKE LEADER'));
  expect(handOver).toHaveBeenCalledWith('t1', 'member');
  expect(await screen.findByText('This no longer exists. Reload the page to see what changed.')).toBeInTheDocument();
});

it('moves focus to the next member after a removal, and to the list when none is left', async () => {
  const user = userEvent.setup();
  const [lea, mo, ia, lu] = [{ ...TEAM.members[0] }, ...['Mo', 'Ia', 'Lu'].map((name) => ({ ...person(name, name), isLeader: false }))];
  renderTools(signedIn('leader'), { ...TEAM, members: [lea, mo, ia, lu] });
  const handOverButton = (name) => screen.getByRole('button', { name: `Make ${name} the leader` });
  async function remove(name, teamAfter) {
    await user.click(await screen.findByRole('button', { name: `Remove ${name} from the team` }));
    vi.mocked(getTeam).mockResolvedValue({ ...TEAM, members: teamAfter });
    await user.click(confirm('REMOVE'));
  }

  await remove('Mo', [lea, ia, lu]);
  await vi.waitFor(() => expect(handOverButton('Ia')).toHaveFocus());

  await remove('Lu', [lea, ia]);
  await vi.waitFor(() => expect(handOverButton('Ia')).toHaveFocus());

  await remove('Ia', [lea]);
  await vi.waitFor(() => expect(screen.getByText('You’re the only member so far.').closest('.team-tools__stack')).toHaveFocus());
});

it('keeps the remove dialog open while the request runs', async () => {
  const user = userEvent.setup();
  vi.mocked(removeMember).mockReturnValue(new Promise(() => {}));
  renderTools(signedIn('leader'));
  await user.click(await screen.findByRole('button', { name: 'Remove Mo from the team' }));
  await user.click(confirm('REMOVE'));
  await user.keyboard('{Escape}');
  expect(screen.getByRole('alertdialog')).toBeInTheDocument();
});

it('resets the invite link after asking, and loads the new one', async () => {
  const user = userEvent.setup();
  renderTools(signedIn('leader'));
  await user.click(await screen.findByRole('button', { name: 'RESET LINK' }));
  await user.click(confirm('RESET'));
  expect(resetInviteLink).toHaveBeenCalledWith('t1');
  await vi.waitFor(() => expect(getMe).toHaveBeenCalledTimes(3)); // on load, before the reset, and again for the new link
});

it('keeps the mentors unpickable until selection opens', async () => {
  vi.mocked(getEventSettings).mockResolvedValue({ mentorSelectionOpensAt: null });
  renderTools(signedIn('leader'));
  expect(await screen.findByText(/Mentor selection isn’t open yet\./)).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Pick Vera as the mentor' })).toBeDisabled();
});

it('opens the picker by itself at the opening time, without loading again', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true, toFake: ['setTimeout', 'clearTimeout', 'Date'] });
  vi.mocked(getEventSettings).mockResolvedValue({ mentorSelectionOpensAt: new Date(Date.now() + 60_000).toISOString() });
  renderTools(signedIn('leader'));
  const pick = await screen.findByRole('button', { name: 'Pick Vera as the mentor' });
  expect(pick).toBeDisabled();
  expect(screen.getByText(/Mentor selection opens on/)).toBeInTheDocument();

  await vi.waitFor(() => expect(vi.getTimerCount()).toBe(1)); // the opening timer is set
  act(() => vi.advanceTimersByTime(60_000));
  expect(pick).toBeEnabled();
  expect(screen.queryByText(/Mentor selection opens on/)).not.toBeInTheDocument();
  expect(getEventSettings).toHaveBeenCalledTimes(1);
});

it.each([
  ['mentor_selection_closed', 'Mentor selection isn’t open yet. See the Mentors page for when it opens.'],
  ['mentor_full', 'This mentor has no free spots. Pick another one.'],
])('explains %s and keeps the pick busy until the mentors are loaded again', async (code, message) => {
  const user = userEvent.setup();
  let showMentors;
  vi.mocked(pickMentor).mockRejectedValueOnce(new ApiError(409, code, code));
  renderTools(signedIn('leader'));
  await user.click(await screen.findByRole('button', { name: 'Pick Vera as the mentor' }));
  vi.mocked(getMentors).mockReturnValueOnce(new Promise((resolve) => { showMentors = resolve; }));
  await user.click(confirm('PICK'));
  expect(pickMentor).toHaveBeenCalledWith('t1', 'm1');
  expect(await screen.findByText(message)).toBeInTheDocument();
  expect(confirm('PICK')).toHaveAttribute('aria-busy', 'true');
  await user.click(confirm('PICK'));
  expect(pickMentor).toHaveBeenCalledTimes(1);

  await act(async () => showMentors([{ ...MENTOR, freeSpots: 0 }]));
  expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Pick Vera as the mentor' })).toBeDisabled();
  expect(screen.getByText(/0 free spots/)).toBeInTheDocument();
  await vi.waitFor(() => expectFocusNear(screen.getByText(message))); // the opener is disabled now
});

it('shows the hidden mentor’s 404 and leaves focus with the result when the mentor leaves the list', async () => {
  const user = userEvent.setup();
  vi.mocked(pickMentor).mockRejectedValueOnce(new ApiError(404, 'not_found', 'gone'));
  renderTools(signedIn('leader'));
  await user.click(await screen.findByRole('button', { name: 'Pick Vera as the mentor' }));
  vi.mocked(getMentors).mockResolvedValue([]);
  await user.click(confirm('PICK'));
  expect(await screen.findByText('No mentors yet.')).toBeInTheDocument();
  const message = screen.getByText('This no longer exists. Reload the page to see what changed.');
  await vi.waitFor(() => expectFocusNear(message));
});

it.each([
  ['a pick', undefined, 'Vera, Acme'],
  ['mentor_already_chosen', new ApiError(409, 'mentor_already_chosen', 'chosen'), 'Ana, Beta'],
])('shows the team’s mentor after %s, with focus on it', async (_, failure, shown) => {
  const user = userEvent.setup();
  if (failure) vi.mocked(pickMentor).mockRejectedValueOnce(failure);
  renderTools(signedIn('leader'));
  await user.click(await screen.findByRole('button', { name: 'Pick Vera as the mentor' }));
  const mentor = failure ? { ...MENTOR, id: 'm2', name: 'Ana', company: 'Beta' } : MENTOR; // another member was first
  vi.mocked(getMe).mockResolvedValue(signedIn('leader', { ...TEAM, mentor }));
  await user.click(confirm('PICK'));

  const line = await screen.findByText(shown);
  expect(screen.getByText('Only an organizer can change the team’s mentor.')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /^Pick / })).not.toBeInTheDocument();
  await vi.waitFor(() => expectFocusNear(line));
});

it('puts focus on the mentor after a pick, also when the team reloads before the mentor list', async () => {
  const user = userEvent.setup();
  renderTools(signedIn('leader'));
  await user.click(await screen.findByRole('button', { name: 'Pick Vera as the mentor' }));
  let showMentors;
  vi.mocked(getMentors).mockReturnValueOnce(new Promise((resolve) => { showMentors = resolve; }));
  vi.mocked(getMe).mockResolvedValue(signedIn('leader', { ...TEAM, mentor: MENTOR }));
  vi.mocked(getTeam).mockResolvedValue({ ...TEAM, mentor: MENTOR });
  await user.click(confirm('PICK'));

  const line = await screen.findByText('Vera, Acme'); // the team has loaded again, the mentor list not yet
  await act(async () => showMentors([{ ...MENTOR, freeSpots: 0 }]));
  await vi.waitFor(() => expect(line.closest('.team-tools__stack')).toHaveFocus());
});

it('drops the picker after a 403 when the team was handed over meanwhile', async () => {
  const user = userEvent.setup();
  vi.mocked(pickMentor).mockRejectedValueOnce(new ApiError(403, 'forbidden', 'no'));
  renderTools(signedIn('leader'));
  await user.click(await screen.findByRole('button', { name: 'Pick Vera as the mentor' }));
  vi.mocked(getMe).mockResolvedValue(signedIn('leader', HANDED_OVER));
  vi.mocked(getTeam).mockResolvedValue(HANDED_OVER);
  await user.click(confirm('PICK'));

  expect(await screen.findByText(/Your leader picks one/)).toBeInTheDocument();
  expect(screen.getByText('You don’t have permission to do this. Reload the page. If you think this is a mistake, write to the organizers.')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /^Pick / })).not.toBeInTheDocument();
});

it.each(['leader', 'member'])('shows the chosen mentor to the %s, with no picker', async (userId) => {
  const team = { ...TEAM, mentor: MENTOR };
  renderTools(signedIn(userId, team), team);
  expect(await screen.findByText('Vera, Acme')).toBeInTheDocument();
  expect(screen.getByText('Only an organizer can change the team’s mentor.')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /^Pick / })).not.toBeInTheDocument();
  expect(getMentors).not.toHaveBeenCalled();
});

it('deletes the team after asking, and drops it from the session even when the refresh fails', async () => {
  const user = userEvent.setup();
  renderTools(signedIn('leader'));
  await user.click(await screen.findByRole('button', { name: 'DELETE TEAM' }));
  vi.mocked(deleteTeam).mockImplementation(async () => {
    vi.mocked(getMe).mockRejectedValue(new ApiError(500, 'internal_error', 'down'));
  });
  await user.click(confirm('DELETE'));

  expect(deleteTeam).toHaveBeenCalledWith('t1');
  await waitFor(() => expect(screen.getByRole('heading', { name: 'All teams' })).toHaveFocus());
  expect(screen.getByText('My team: none')).toBeInTheDocument();
  await vi.waitFor(() => expect(getMe).toHaveBeenCalledTimes(3));
  expect(screen.getByText('My team: none')).toBeInTheDocument();
});

it('keeps the delete dialog open while the request runs', async () => {
  const user = userEvent.setup();
  vi.mocked(deleteTeam).mockReturnValue(new Promise(() => {}));
  renderTools(signedIn('leader'));
  await user.click(await screen.findByRole('button', { name: 'DELETE TEAM' }));
  await user.click(confirm('DELETE'));
  await user.keyboard('{Escape}');
  expect(screen.getByRole('alertdialog')).toBeInTheDocument();
});

it('reloads the team after a refused deletion, and keeps the error in sight', async () => {
  const user = userEvent.setup();
  vi.mocked(deleteTeam).mockRejectedValueOnce(new ApiError(403, 'forbidden', 'no'));
  renderTools(signedIn('leader'));
  await user.click(await screen.findByRole('button', { name: 'DELETE TEAM' }));
  vi.mocked(getMe).mockResolvedValue(signedIn('leader', HANDED_OVER));
  vi.mocked(getTeam).mockResolvedValue(HANDED_OVER);
  await user.click(confirm('DELETE'));

  await vi.waitFor(() => expect(heading('Delete the team')).not.toBeInTheDocument());
  for (const name of ['Team settings', 'Members', 'Invite link']) expect(heading(name)).not.toBeInTheDocument();
  expect(screen.getByText('You don’t have permission to do this. Reload the page. If you think this is a mistake, write to the organizers.')).toBeInTheDocument();
  expect(screen.getByText('My team: Rakia')).toBeInTheDocument();
});

it('reloads the team when resetting the link is forbidden', async () => {
  const user = userEvent.setup();
  vi.mocked(resetInviteLink).mockRejectedValueOnce(new ApiError(403, 'forbidden', 'no'));
  renderTools(signedIn('leader'));
  await user.click(await screen.findByRole('button', { name: 'RESET LINK' }));
  await user.click(confirm('RESET'));
  expect(await screen.findByText('You don’t have permission to do this. Reload the page. If you think this is a mistake, write to the organizers.')).toBeInTheDocument();
  await vi.waitFor(() => expect(getTeam).toHaveBeenCalledTimes(2));
});

it('copies the invite link', async () => {
  const user = userEvent.setup();
  renderTools(signedIn('leader'));
  await user.click(await screen.findByRole('button', { name: 'COPY LINK' }));
  expect(await screen.findByText('Link copied.')).toBeInTheDocument();
  expect(await navigator.clipboard.readText()).toBe(`${window.location.origin}/join/tok123`);
});

// Shows a join request from Nia, an invitation to Ina and Fea without a team, as the leader
async function renderWithPeople() {
  vi.mocked(listJoinRequests).mockResolvedValue([{ id: 'r1', user: person('new', 'Nia') }]);
  vi.mocked(listInvitations).mockResolvedValue([{ id: 'i1', user: person('inv', 'Ina') }]);
  vi.mocked(listPeopleLookingForTeam).mockResolvedValue([person('free', 'Fea')]);
  renderTools(signedIn('leader'));
  for (const name of ['Nia', 'Ina', 'Vera, Acme']) await screen.findByText(name); // every list has loaded
}

const click = (user, name) => user.click(screen.getByRole('button', { name }));
async function inviteFea(user) {
  await user.selectOptions(screen.getByLabelText('Participant without a team'), 'free');
  await click(user, 'INVITE');
}
async function clickAndConfirm(user, name, confirmName) {
  await click(user, name);
  await user.click(await screen.findByRole('button', { name: confirmName }));
}

it.each([
  ['accepting a join request', 403, answerJoinRequest, (user) => click(user, 'ACCEPT')],
  ['declining a join request', 404, answerJoinRequest, (user) => click(user, 'DECLINE')],
  ['inviting someone', 403, invite, inviteFea],
  ['cancelling an invitation', 404, cancelInvitation, (user) => click(user, 'CANCEL INVITATION')],
])('hides the leader tools from a former leader after %s fails with a %i', async (_, status, call, act) => {
  const user = userEvent.setup();
  const code = status === 403 ? 'forbidden' : 'not_found';
  vi.mocked(call).mockRejectedValueOnce(new ApiError(status, code, 'no'));
  await renderWithPeople();
  vi.mocked(getMe).mockResolvedValue(signedIn('leader', HANDED_OVER));
  vi.mocked(getTeam).mockResolvedValue(HANDED_OVER);
  await act(user);

  await vi.waitFor(() => expect(heading('Join requests')).not.toBeInTheDocument());
  expect(heading('Invite people')).not.toBeInTheDocument();
  expect(screen.getByText(errorMessage(code))).toBeInTheDocument();
});

it.each([
  ['save the project', updateTeam, async (user) => {
    await user.type(screen.getByLabelText('Project title'), 'Bus tracker');
    await click(user, 'SAVE PROJECT');
  }],
  ['save the settings', updateTeam, async (user) => {
    await user.type(screen.getByLabelText('Team name'), 'X');
    await click(user, 'SAVE SETTINGS');
  }],
  ['remove a member', removeMember, (user) => clickAndConfirm(user, 'Remove Mo from the team', 'REMOVE')],
  ['reset the invite link', resetInviteLink, (user) => clickAndConfirm(user, 'RESET LINK', 'RESET')],
  ['accept a join request', answerJoinRequest, (user) => click(user, 'ACCEPT')],
  ['invite someone', invite, inviteFea],
  ['cancel an invitation', cancelInvitation, (user) => click(user, 'CANCEL INVITATION')],
  ['pick a mentor', pickMentor, (user) => clickAndConfirm(user, 'Pick Vera as the mentor', 'PICK')],
  ['leave', leaveTeam, (user) => clickAndConfirm(user, 'LEAVE TEAM', 'LEAVE')],
  ['delete the team', deleteTeam, (user) => clickAndConfirm(user, 'DELETE TEAM', 'DELETE')],
])('doesn’t %s for an account that signed in from another tab, and says so', async (_, call, act) => {
  const user = userEvent.setup();
  await renderWithPeople();
  vi.mocked(getMe).mockResolvedValue({ ...signedIn('someone'), team: null });
  await act(user);

  expect(await screen.findByText(i18n.t('errors.account_changed'))).toBeInTheDocument();
  expect(call).not.toHaveBeenCalled();
  expect(heading('Project')).not.toBeInTheDocument();
});

it('gives a teammate who signs in from another tab an empty project form, not what the first one typed', async () => {
  const user = userEvent.setup();
  renderTools(signedIn('leader'));
  await user.type(await screen.findByLabelText('Project title'), 'Bus tracker');
  vi.mocked(getMe).mockResolvedValue(signedIn('member'));
  await click(user, 'SAVE PROJECT');
  expect(await screen.findByText(i18n.t('errors.account_changed'))).toBeInTheDocument();

  expect(screen.getByLabelText('Project title')).toHaveValue('');
  await click(user, 'SAVE PROJECT');
  expect(await screen.findByText('Nothing changed, so there was nothing to save.')).toBeInTheDocument();
  expect(updateTeam).not.toHaveBeenCalled();
});

it.each([
  ['DECLINE', answerJoinRequest, listJoinRequests],
  ['CANCEL INVITATION', cancelInvitation, listInvitations],
])('sends %s once, also when it’s pressed again while the list reloads', async (name, call, list) => {
  const user = userEvent.setup();
  await renderWithPeople();
  vi.mocked(list).mockReturnValue(new Promise(() => {})); // the answered row is still there
  await click(user, name);
  await vi.waitFor(() => expect(screen.getByRole('button', { name })).not.toHaveAttribute('aria-busy'));
  await click(user, name);
  expect(call).toHaveBeenCalledTimes(1);
});

it('says a join request was declined and moves focus to the next request', async () => {
  const user = userEvent.setup();
  const [nia, ora] = [{ id: 'r1', user: person('new', 'Nia') }, { id: 'r2', user: person('new2', 'Ora') }];
  vi.mocked(listJoinRequests).mockResolvedValue([nia, ora]);
  renderTools(signedIn('leader'));
  const row = (await screen.findByText('Nia')).closest('li');
  vi.mocked(listJoinRequests).mockResolvedValue([ora]);

  await user.click(within(row).getByRole('button', { name: 'DECLINE' }));

  expect(await screen.findByText('The request from Nia was declined.')).toBeInTheDocument();
  await waitFor(() => expect(within(screen.getByText('Ora').closest('li')).getByRole('button', { name: 'ACCEPT' })).toHaveFocus());
});

it('says an invitation was cancelled and keeps focus in its list when it was the last one', async () => {
  const user = userEvent.setup();
  await renderWithPeople();
  vi.mocked(listInvitations).mockResolvedValue([]);

  await click(user, 'CANCEL INVITATION');

  expect(await screen.findByText('The invitation to Ina was cancelled.')).toBeInTheDocument();
  await waitFor(() => expect(screen.getByLabelText('Participant without a team').closest('.team-tools__stack')).toHaveFocus());
});

it('shows the hand-over tool to a member who became the leader before they confirmed leaving', async () => {
  const user = userEvent.setup();
  vi.mocked(leaveTeam).mockRejectedValueOnce(new ApiError(409, 'leader_must_transfer', 'transfer'));
  renderTools(signedIn('member'));
  await user.click(await screen.findByRole('button', { name: 'LEAVE TEAM' }));
  vi.mocked(getMe).mockResolvedValue(signedIn('member', HANDED_OVER));
  vi.mocked(getTeam).mockResolvedValue(HANDED_OVER);
  await user.click(await screen.findByRole('button', { name: 'LEAVE' }));

  expect(await screen.findByRole('button', { name: 'Make Lea the leader' })).toBeInTheDocument();
  expect(screen.getByText('Hand over the team first')).toBeInTheDocument();
});
