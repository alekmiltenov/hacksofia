import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { getMe, getTracks } from '../../api/hackathonApi.js';
import { ApiError } from '../../api/client.js';
import { handOver, removeMember, resetInviteLink, updateTeam } from '../../api/teamApi.js';
import { SessionProvider } from '../../hooks/useSession.jsx';
import i18n from '../../i18n/i18n.js';
import { ToastProvider } from '../../ui/Toast.jsx';
import TeamTools from './TeamTools.jsx';

vi.mock('../../api/hackathonApi.js', () => ({ getMe: vi.fn(), getTracks: vi.fn() }));
vi.mock('../../api/teamApi.js', () => ({
  handOver: vi.fn(),
  listInvitations: vi.fn().mockResolvedValue([]),
  listJoinRequests: vi.fn().mockResolvedValue([]),
  listTeamlessPeople: vi.fn().mockResolvedValue([]),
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
};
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
  for (const call of [handOver, removeMember, resetInviteLink]) vi.mocked(call).mockReset().mockResolvedValue(undefined);
  vi.mocked(updateTeam).mockReset().mockResolvedValue(TEAM);
});

it('hides the leader tools from members', async () => {
  renderTools(signedIn('member'));
  expect(await screen.findByRole('heading', { name: 'Project' })).toBeInTheDocument(); // the session has loaded
  for (const name of ['Team settings', 'Members', 'Invite link']) expect(heading(name)).not.toBeInTheDocument();
  expect(getTracks).not.toHaveBeenCalled();
});

it('gives the leader the settings, members and invite link tools', async () => {
  renderTools(signedIn('leader'));
  expect(await screen.findByRole('heading', { name: 'Team settings' })).toBeInTheDocument();
  for (const name of ['Members', 'Invite link']) expect(heading(name)).toBeInTheDocument();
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
