import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeAll, beforeEach, expect, it, vi } from 'vitest';
import {
  addTeamMember,
  createTeam,
  deleteTeam,
  getIncompleteTeams,
  listTeams,
  listTracks,
  listUsers,
  mentorsApi,
  removeTeamMember,
  updateTeam,
} from '../../api/adminApi.js';
import i18n from '../../i18n/i18n.js';
import { ToastProvider } from '../../ui/Toast.jsx';
import AdminTeamsPage from './AdminTeamsPage.jsx';

vi.mock('../../api/adminApi.js', () => ({
  listTeams: vi.fn(),
  listUsers: vi.fn(),
  listTracks: vi.fn(),
  mentorsApi: { list: vi.fn() },
  getIncompleteTeams: vi.fn(),
  createTeam: vi.fn(),
  updateTeam: vi.fn(),
  deleteTeam: vi.fn(),
  addTeamMember: vi.fn(),
  removeTeamMember: vi.fn(),
}));

const member = (id, name) => ({ id, name });
const project = { title: null, description: null, repoUrl: null, websiteUrl: null };
const TEAMS = [
  {
    id: 'rakia',
    name: 'Rakia',
    leaderId: 'ana',
    members: [member('ana', 'Ana'), member('boris', 'Boris')],
    track: { id: 'health', nameBg: 'Здраве', nameEn: 'Health' },
    mentor: { id: 'maria', name: 'Maria' },
    stack: ['React'],
    openRoles: [],
    targetSize: null,
    project: { title: 'App', description: 'Helps', repoUrl: 'https://github.com/a/b', websiteUrl: null },
  },
  {
    id: 'five',
    name: 'Five',
    leaderId: 'f1',
    members: ['f1', 'f2', 'f3', 'f4', 'f5'].map((id) => member(id, id.toUpperCase())),
    track: null,
    mentor: null,
    stack: [],
    openRoles: [],
    targetSize: null,
    project,
  },
  { id: 'solo', name: 'Solo', leaderId: 'sam', members: [member('sam', 'Sam')], track: null, mentor: null, stack: [], openRoles: [], targetSize: null, project },
];
const user = (id, name, teamId = null, teamName = null) => ({ id, name, email: `${id}@example.test`, teamId, teamName });
const USERS = [
  user('ana', 'Ana', 'rakia', 'Rakia'),
  user('boris', 'Boris', 'rakia', 'Rakia'),
  ...['f1', 'f2', 'f3', 'f4', 'f5'].map((id) => user(id, id.toUpperCase(), 'five', 'Five')),
  user('sam', 'Sam', 'solo', 'Solo'),
  user('tina', 'Tina'),
];
const MENTORS = [
  { id: 'maria', name: 'Maria', isVisible: true, teamCount: 1, maxTeams: 1 },
  { id: 'hidden', name: 'Hugo', isVisible: false, teamCount: 0, maxTeams: 2 },
];
const INCOMPLETE = {
  teams: [{ id: 'solo', name: 'Solo', members: [{ id: 'sam', name: 'Sam', email: 'sam@example.test' }], reasons: ['one_member', 'missing_repo_url'] }],
  teamlessParticipants: [{ id: 'tina', name: 'Tina', email: 'tina@example.test', school: '91 НЕГ', grade: 'uni2', skills: ['design', 'ai_ml'] }],
};

const rowOf = (name) => screen.getByRole('cell', { name }).closest('tr');
const conflict = (code) => Object.assign(new Error(code), { code });

async function renderPage() {
  const view = userEvent.setup();
  render(<ToastProvider><AdminTeamsPage /></ToastProvider>);
  await screen.findByRole('heading', { name: 'Matching' });
  return view;
}

beforeAll(() => i18n.changeLanguage('en'));

beforeEach(() => {
  vi.mocked(listTeams).mockReset().mockResolvedValue(TEAMS);
  vi.mocked(listUsers).mockReset().mockResolvedValue(USERS);
  vi.mocked(listTracks).mockReset().mockResolvedValue([{ id: 'health', nameBg: 'Здраве', nameEn: 'Health' }]);
  vi.mocked(mentorsApi.list).mockReset().mockResolvedValue(MENTORS);
  vi.mocked(getIncompleteTeams).mockReset().mockResolvedValue(INCOMPLETE);
  for (const call of [createTeam, updateTeam, deleteTeam, addTeamMember, removeTeamMember]) vi.mocked(call).mockReset().mockResolvedValue({});
});

it('lists each team with its leader, members, track, mentor and project', async () => {
  await renderPage();

  const cells = within(rowOf('Rakia')).getAllByRole('cell').map((cell) => cell.textContent);
  expect(cells.slice(0, 6)).toEqual(['Rakia', 'Ana', '2/5MEMBERS', 'Health', 'Maria', '3/3 filled']);
  expect(within(rowOf('Five')).getAllByRole('cell')[5]).toHaveTextContent('0/3 filled');
});

it('creates a team with a teamless leader', async () => {
  const view = await renderPage();

  await view.click(screen.getByRole('button', { name: 'NEW TEAM' }));
  const dialog = screen.getByRole('dialog', { name: 'New team' });
  const leader = within(dialog).getByRole('combobox', { name: /Leader/ });
  expect(within(leader).getAllByRole('option').map((option) => option.textContent)).toEqual(['Choose a person', 'Tina · tina@example.test']);
  await view.type(within(dialog).getByRole('textbox', { name: /Name/ }), 'Newbies');
  await view.selectOptions(leader, 'tina');
  await view.click(within(dialog).getByRole('button', { name: 'SAVE' }));

  expect(createTeam).toHaveBeenCalledWith({ name: 'Newbies', leaderId: 'tina' });
  expect(await screen.findByText('Saved.')).toBeInTheDocument();
});

it('edits a team, sending only what changed, with hidden mentors on offer', async () => {
  const view = await renderPage();

  await view.click(within(rowOf('Rakia')).getByRole('button', { name: 'EDIT' }));
  const dialog = screen.getByRole('dialog', { name: 'Edit team' });
  const mentor = within(dialog).getByRole('combobox', { name: 'Mentor' });
  expect(within(mentor).getByRole('option', { name: 'Hugo · hidden · 0/2 teams' })).toBeInTheDocument();
  await view.selectOptions(mentor, 'hidden');
  await view.selectOptions(within(dialog).getByRole('combobox', { name: 'Leader' }), 'boris');
  await view.selectOptions(within(dialog).getByRole('combobox', { name: 'Target team size' }), '4');
  await view.type(within(dialog).getByRole('textbox', { name: 'Open roles' }), 'Designer, Backend');
  await view.click(within(dialog).getByRole('button', { name: 'SAVE' }));

  expect(updateTeam).toHaveBeenCalledWith('rakia', { leaderId: 'boris', mentorId: 'hidden', targetSize: 4, openRoles: ['Designer', 'Backend'] });
});

it('shows the server’s field errors next to their inputs, a list item’s on its list', async () => {
  vi.mocked(updateTeam).mockRejectedValue({ code: 'validation_failed', fields: { repoUrl: 'invalid', 'stack.1': 'too_long' } });
  const view = await renderPage();

  await view.click(within(rowOf('Rakia')).getByRole('button', { name: 'EDIT' }));
  const dialog = screen.getByRole('dialog', { name: 'Edit team' });
  await view.type(within(dialog).getByRole('textbox', { name: 'Stack' }), ', Svelte');
  await view.click(within(dialog).getByRole('button', { name: 'SAVE' }));

  expect(await within(dialog).findByRole('alert')).toHaveTextContent('Some of the details are not valid');
  expect(within(dialog).getByRole('textbox', { name: 'GitHub repo' })).toHaveAccessibleDescription(/Not a valid value/);
  expect(within(dialog).getByRole('textbox', { name: 'Stack' })).toHaveAccessibleDescription(/Too long/);
});

it('explains a full mentor and a taken name', async () => {
  vi.mocked(updateTeam).mockRejectedValueOnce(conflict('mentor_full')).mockRejectedValueOnce(conflict('team_name_taken'));
  const view = await renderPage();

  await view.click(within(rowOf('Five')).getByRole('button', { name: 'EDIT' }));
  const dialog = screen.getByRole('dialog', { name: 'Edit team' });
  await view.selectOptions(within(dialog).getByRole('combobox', { name: 'Mentor' }), 'maria');
  await view.click(within(dialog).getByRole('button', { name: 'SAVE' }));
  expect(await within(dialog).findByRole('alert')).toHaveTextContent('This mentor has no free spots. Pick another one, or raise their limit under Mentors.');

  await view.click(within(dialog).getByRole('button', { name: 'SAVE' }));
  expect(await within(dialog).findByText('Another team already uses this name.')).toBeInTheDocument();
});

it('deletes a team after confirming', async () => {
  const view = await renderPage();

  await view.click(within(rowOf('Solo')).getByRole('button', { name: 'DELETE' }));
  const confirm = screen.getByRole('alertdialog', { name: 'Delete this team?' });
  expect(confirm).toHaveTextContent('Its 1 member stays, without a team');
  await view.click(within(confirm).getByRole('button', { name: 'DELETE' }));

  expect(deleteTeam).toHaveBeenCalledWith('solo');
});

it('moves someone into a team, warning when that deletes their solo team', async () => {
  const view = await renderPage();

  await view.click(within(rowOf('Rakia')).getByRole('button', { name: 'MEMBERS' }));
  const dialog = screen.getByRole('dialog', { name: 'Members of Rakia' });
  await view.selectOptions(within(dialog).getByRole('combobox', { name: /Add a person/ }), 'sam');
  expect(within(dialog).getByText(/Sam is the only member of “Solo”, so moving them deletes that team/)).toBeInTheDocument();
  await view.click(within(dialog).getByRole('button', { name: 'ADD' }));

  expect(addTeamMember).toHaveBeenCalledWith('rakia', 'sam');
  expect(await screen.findByText('Sam is now in “Rakia”.')).toBeInTheDocument();
  expect(listTeams.mock.calls.length).toBeGreaterThan(2); // the table and the choices reloaded
});

it.each([
  ['team_full', 'This team is already full.', 'A team has at most 5 members.'],
  ['leader_must_transfer', 'The leader has to hand the team over', 'This person leads a team with other members.'],
  ['already_in_team', 'Already in a team.', 'This person is already in this team.'],
])('explains %s when adding a member', async (code, title, fix) => {
  vi.mocked(addTeamMember).mockRejectedValue(conflict(code));
  const view = await renderPage();

  await view.click(within(rowOf('Five')).getByRole('button', { name: 'MEMBERS' }));
  const dialog = screen.getByRole('dialog', { name: 'Members of Five' });
  await view.selectOptions(within(dialog).getByRole('combobox', { name: /Add a person/ }), 'tina');
  await view.click(within(dialog).getByRole('button', { name: 'ADD' }));

  const toast = await screen.findByText(fix, { exact: false });
  expect(toast.closest('.ui-alert')).toHaveTextContent(title);
});

it('removes a member after confirming, and explains why the leader can’t be removed', async () => {
  vi.mocked(removeTeamMember).mockResolvedValueOnce(undefined).mockRejectedValueOnce(conflict('leader_must_transfer'));
  const view = await renderPage();

  await view.click(within(rowOf('Rakia')).getByRole('button', { name: 'MEMBERS' }));
  const dialog = screen.getByRole('dialog', { name: 'Members of Rakia' });
  const [leaderRow, boris] = within(dialog).getAllByRole('listitem');
  expect(leaderRow).toHaveTextContent('Ana LEADER');

  await view.click(within(boris).getByRole('button', { name: 'REMOVE' }));
  await view.click(within(screen.getByRole('alertdialog', { name: 'Remove this member?' })).getByRole('button', { name: 'REMOVE' }));
  expect(removeTeamMember).toHaveBeenCalledWith('rakia', 'boris');
  expect(await screen.findByText('Boris is no longer in “Rakia”.')).toBeInTheDocument();

  await view.click(within(leaderRow).getByRole('button', { name: 'REMOVE' }));
  await view.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'REMOVE' }));
  expect(await screen.findByText(/To remove the leader, edit the team and make another member its leader first/)).toBeInTheDocument();
  expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
});

it('matches a teamless person to a team with free spots', async () => {
  const view = await renderPage();

  const matching = screen.getByRole('region', { name: 'Matching' });
  expect(within(matching).getByText('ONE MEMBER')).toBeInTheDocument();
  expect(within(matching).getByText('NO REPO')).toBeInTheDocument();
  const tina = within(matching).getByRole('heading', { name: 'Tina' }).closest('li');
  expect(tina).toHaveTextContent('tina@example.test · University, year 2 · 91 НЕГ');
  expect(within(tina).getByRole('list', { name: 'Skills' })).toHaveTextContent('DesignAI / ML');
  const team = within(tina).getByRole('combobox', { name: 'Put in a team' });
  expect(within(team).getAllByRole('option').map((option) => option.textContent)).toEqual(['Choose a team', 'Rakia · 2/5', 'Solo · 1/5']);

  await view.selectOptions(team, 'solo');
  await view.click(within(tina).getByRole('button', { name: 'ADD' }));
  expect(addTeamMember).toHaveBeenCalledWith('solo', 'tina');
  expect(await screen.findByText('Tina is now in “Solo”.')).toBeInTheDocument();
});
