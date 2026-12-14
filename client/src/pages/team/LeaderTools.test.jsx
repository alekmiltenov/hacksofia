import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { getEventSettings, getMe, getTracks } from '../../api/hackathonApi.js';
import { ApiError } from '../../api/client.js';
import { deleteTeam, handOver, listMentors, pickMentor, removeMember, resetInviteLink, updateTeam } from '../../api/teamApi.js';
import { SessionProvider } from '../../hooks/useSession.jsx';
import i18n from '../../i18n/i18n.js';
import { ToastProvider } from '../../ui/Toast.jsx';
import TeamTools from './TeamTools.jsx';

vi.mock('../../api/hackathonApi.js', () => ({ getEventSettings: vi.fn(), getMe: vi.fn(), getTracks: vi.fn() }));
vi.mock('../../api/teamApi.js', () => ({
  deleteTeam: vi.fn(),
  handOver: vi.fn(),
  listInvitations: vi.fn().mockResolvedValue([]),
  listJoinRequests: vi.fn().mockResolvedValue([]),
  listMentors: vi.fn(),
  listTeamlessPeople: vi.fn().mockResolvedValue([]),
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

function renderTools(me, team = TEAM) {
  vi.mocked(getMe).mockResolvedValue(me);
  render(
    <SessionProvider>
      <MemoryRouter>
        <ToastProvider>
          <TeamTools team={team} onChange={vi.fn()} />
        </ToastProvider>
      </MemoryRouter>
    </SessionProvider>,
  );
}

const heading = (name) => screen.queryByRole('heading', { name });
const confirm = (name) => within(screen.getByRole('alertdialog')).getByRole('button', { name });

beforeAll(() => i18n.changeLanguage('en'));

beforeEach(() => {
  vi.mocked(getTracks).mockReset().mockResolvedValue([]);
  vi.mocked(getEventSettings).mockReset().mockResolvedValue({ mentorSelectionOpensAt: PAST });
  vi.mocked(listMentors).mockReset().mockResolvedValue([MENTOR]);
  for (const call of [deleteTeam, handOver, pickMentor, removeMember, resetInviteLink]) vi.mocked(call).mockReset().mockResolvedValue(undefined);
  vi.mocked(updateTeam).mockReset().mockResolvedValue(TEAM);
});

it('hides the leader tools from members, who only see who picks the mentor', async () => {
  renderTools(signedIn('member'));
  expect(await screen.findByRole('heading', { name: 'Project' })).toBeInTheDocument(); // the session has loaded
  for (const name of ['Team settings', 'Members', 'Invite link', 'Delete the team']) expect(heading(name)).not.toBeInTheDocument();
  expect(screen.getByText(/Your leader picks one/)).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /^Pick / })).not.toBeInTheDocument();
  expect(listMentors).not.toHaveBeenCalled();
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
  expect(await screen.findByText('We couldn’t find what you asked for.')).toBeInTheDocument();
});

it('resets the invite link after asking, and loads the new one', async () => {
  const user = userEvent.setup();
  renderTools(signedIn('leader'));
  await user.click(await screen.findByRole('button', { name: 'RESET LINK' }));
  await user.click(confirm('RESET'));
  expect(resetInviteLink).toHaveBeenCalledWith('t1');
  await vi.waitFor(() => expect(getMe).toHaveBeenCalledTimes(2));
});

it('keeps the mentors unpickable until selection opens', async () => {
  vi.mocked(getEventSettings).mockResolvedValue({ mentorSelectionOpensAt: null });
  renderTools(signedIn('leader'));
  expect(await screen.findByText(/Mentor selection isn’t open yet\./)).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Pick Vera as the mentor' })).toBeDisabled();
});

it.each([
  ['mentor_selection_closed', 'Mentor selection isn’t open yet.'],
  ['mentor_full', 'This mentor has no free spots.'],
  ['mentor_already_chosen', 'The team already has a mentor. Only an organizer can change it.'],
])('picks a mentor after asking, and explains %s', async (code, message) => {
  const user = userEvent.setup();
  vi.mocked(pickMentor).mockRejectedValueOnce(new ApiError(409, code, code));
  renderTools(signedIn('leader'));
  await user.click(await screen.findByRole('button', { name: 'Pick Vera as the mentor' }));
  await user.click(confirm('PICK'));
  expect(pickMentor).toHaveBeenCalledWith('t1', 'm1');
  expect(await screen.findByText(message)).toBeInTheDocument();
});

it('shows the chosen mentor to every member, with no picker', async () => {
  const team = { ...TEAM, mentor: MENTOR };
  renderTools(signedIn('leader', team), team);
  expect(await screen.findByText('Vera, Acme')).toBeInTheDocument();
  expect(screen.getByText('Only an organizer can change the team’s mentor.')).toBeInTheDocument();
  expect(listMentors).not.toHaveBeenCalled();
});

it('deletes the team after asking', async () => {
  const user = userEvent.setup();
  renderTools(signedIn('leader'));
  await user.click(await screen.findByRole('button', { name: 'DELETE TEAM' }));
  await user.click(confirm('DELETE'));
  expect(deleteTeam).toHaveBeenCalledWith('t1');
});
