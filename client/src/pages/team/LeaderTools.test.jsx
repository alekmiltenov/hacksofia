import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { getMe, getTracks } from '../../api/hackathonApi.js';
import { ApiError } from '../../api/client.js';
import { handOver, removeMember, resetInviteLink, updateTeam } from '../../api/teamApi.js';
import { SessionProvider } from '../../hooks/useSession.jsx';
import { errorMessage } from '../../i18n/format.js';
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

// Returns the page's onChange, which the tools call to load the team again
function renderTools(me, team = TEAM) {
  const onChange = vi.fn();
  vi.mocked(getMe).mockResolvedValue(me);
  render(
    <SessionProvider>
      <MemoryRouter>
        <ToastProvider>
          <TeamTools team={team} onChange={onChange} />
        </ToastProvider>
      </MemoryRouter>
    </SessionProvider>,
  );
  return onChange;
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
  expect(screen.getByRole('alert')).toHaveTextContent('Another team already uses this name.'); // announced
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
  const onChange = renderTools(signedIn('leader'));
  await user.type(await screen.findByLabelText('Team name'), 'X');
  await user.click(screen.getByRole('button', { name: 'SAVE SETTINGS' }));
  expect(await screen.findByText('You don’t have permission to do this.')).toBeInTheDocument();
  expect(onChange).toHaveBeenCalled();
});

it.each([
  ['a server error', new ApiError(500, 'internal_error', 'oops')],
  ['a dropped connection', new TypeError('Failed to fetch')],
])('keeps the page and the typed settings after %s', async (label, failure) => {
  const user = userEvent.setup();
  vi.mocked(updateTeam).mockRejectedValueOnce(failure);
  const onChange = renderTools(signedIn('leader'));
  const name = await screen.findByLabelText('Team name');
  await user.type(name, 'X');
  await user.click(screen.getByRole('button', { name: 'SAVE SETTINGS' }));
  expect(await screen.findByText(errorMessage(failure.code))).toBeInTheDocument();
  expect(onChange).not.toHaveBeenCalled();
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
  expect(await screen.findByText('We couldn’t find what you asked for.')).toBeInTheDocument();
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
  await vi.waitFor(() => expect(getMe).toHaveBeenCalledTimes(2));
});

it('reloads the team when resetting the link is forbidden', async () => {
  const user = userEvent.setup();
  vi.mocked(resetInviteLink).mockRejectedValueOnce(new ApiError(403, 'forbidden', 'no'));
  const onChange = renderTools(signedIn('leader'));
  await user.click(await screen.findByRole('button', { name: 'RESET LINK' }));
  await user.click(confirm('RESET'));
  expect(await screen.findByText('You don’t have permission to do this.')).toBeInTheDocument();
  expect(onChange).toHaveBeenCalled();
});

it('copies the invite link', async () => {
  const user = userEvent.setup();
  renderTools(signedIn('leader'));
  await user.click(await screen.findByRole('button', { name: 'COPY LINK' }));
  expect(await screen.findByText('Link copied.')).toBeInTheDocument();
  expect(await navigator.clipboard.readText()).toBe(`${window.location.origin}/join/tok123`);
});
