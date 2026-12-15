import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeAll, beforeEach, expect, it, vi } from 'vitest';
import {
  addTeamMember,
  createTeam,
  deleteTeam,
  getIncompleteTeams,
  listParticipants,
  listTeams,
  mentorsApi,
  removeTeamMember,
  tracksApi,
  updateTeam,
} from '../../api/adminApi.js';
import i18n from '../../i18n/i18n.js';
import { ToastProvider } from '../../ui/Toast.jsx';
import AdminTeamsPage from './AdminTeamsPage.jsx';

vi.mock('../../api/adminApi.js', () => ({
  listParticipants: vi.fn(),
  listTeams: vi.fn(),
  tracksApi: { list: vi.fn() },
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
const withoutBoris = { ...TEAMS[0], members: [TEAMS[0].members[0]] };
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
const conflict = (code, fields) => Object.assign(new Error(code), { code, fields });
const moveDeletesTeam = (teamName) => conflict('move_deletes_team', { teamName });

async function renderPage() {
  const view = userEvent.setup();
  render(<ToastProvider><AdminTeamsPage /></ToastProvider>);
  await screen.findByRole('heading', { name: 'Matching' });
  return view;
}

beforeAll(() => i18n.changeLanguage('en'));

beforeEach(() => {
  vi.mocked(listTeams).mockReset().mockResolvedValue(TEAMS);
  vi.mocked(listParticipants).mockReset().mockResolvedValue(USERS);
  vi.mocked(tracksApi.list).mockReset().mockResolvedValue([{ id: 'health', nameBg: 'Здраве', nameEn: 'Health' }]);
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

it('says the person, not the admin, is already in a team when creating a team for them', async () => {
  vi.mocked(createTeam).mockRejectedValue(conflict('already_in_team'));
  const view = await renderPage();

  await view.click(screen.getByRole('button', { name: 'NEW TEAM' }));
  const dialog = screen.getByRole('dialog', { name: 'New team' });
  await view.type(within(dialog).getByRole('textbox', { name: /Name/ }), 'Newbies');
  await view.selectOptions(within(dialog).getByRole('combobox', { name: /Leader/ }), 'tina');
  await view.click(within(dialog).getByRole('button', { name: 'SAVE' }));

  expect(await screen.findByText('This person is already in a team. Choose someone else.')).toBeInTheDocument();
});

it('opens the members of a new team clicked before the other lists have it', async () => {
  const view = await renderPage();
  let finishLoading;
  vi.mocked(listTeams).mockResolvedValue([...TEAMS, { ...TEAMS[2], id: 'newbies', name: 'Newbies' }]);
  vi.mocked(listParticipants).mockReturnValue(new Promise((resolve) => (finishLoading = resolve)));

  await view.click(screen.getByRole('button', { name: 'NEW TEAM' }));
  const dialog = screen.getByRole('dialog', { name: 'New team' });
  await view.type(within(dialog).getByRole('textbox', { name: /Name/ }), 'Newbies');
  await view.selectOptions(within(dialog).getByRole('combobox', { name: /Leader/ }), 'tina');
  await view.click(within(dialog).getByRole('button', { name: 'SAVE' }));
  await screen.findByRole('cell', { name: 'Newbies' });
  await view.click(within(rowOf('Newbies')).getByRole('button', { name: 'MEMBERS' }));
  finishLoading(USERS);

  expect(await screen.findByRole('dialog', { name: 'Members of Newbies' })).toBeInTheDocument();
});

it('edits a team, sending only what changed, with hidden mentors on offer', async () => {
  const view = await renderPage();

  await view.click(within(rowOf('Rakia')).getByRole('button', { name: /^EDIT/ }));
  const dialog = screen.getByRole('dialog', { name: 'Edit team' });
  const mentor = within(dialog).getByRole('combobox', { name: 'Mentor' });
  expect(within(mentor).getByRole('option', { name: 'Hugo · hidden · 0/2 teams' })).toBeInTheDocument();
  await view.selectOptions(mentor, 'hidden');
  await view.selectOptions(within(dialog).getByRole('combobox', { name: 'Leader' }), 'boris');
  await view.selectOptions(within(dialog).getByRole('combobox', { name: 'Target team size' }), '4');
  await view.type(within(dialog).getByRole('textbox', { name: 'Open roles' }), 'Designer{Enter}Backend, APIs');
  await view.click(within(dialog).getByRole('button', { name: 'SAVE' }));

  expect(updateTeam).toHaveBeenCalledWith('rakia', { leaderId: 'boris', mentorId: 'hidden', targetSize: 4, openRoles: ['Designer', 'Backend, APIs'] });
});

it('waits for the track and mentor lists instead of saying the team has none, and saves without clearing them', async () => {
  vi.mocked(listParticipants).mockRejectedValue(conflict('unknown_error'));
  const view = userEvent.setup();
  render(<ToastProvider><AdminTeamsPage /></ToastProvider>);
  await screen.findByRole('cell', { name: 'Rakia' });
  await screen.findByText('We couldn’t load the people, tracks and mentors');

  await view.click(within(rowOf('Rakia')).getByRole('button', { name: /^EDIT/ }));
  const dialog = screen.getByRole('dialog', { name: 'Edit team' });
  expect(within(dialog).queryByRole('combobox', { name: 'Mentor' })).not.toBeInTheDocument();
  expect(within(dialog).queryByRole('combobox', { name: 'Track' })).not.toBeInTheDocument();
  await view.type(within(dialog).getByRole('textbox', { name: /Name/ }), ' 2');
  await view.click(within(dialog).getByRole('button', { name: 'SAVE' }));
  expect(updateTeam).toHaveBeenCalledWith('rakia', { name: 'Rakia 2' });

  await view.click(within(rowOf('Rakia')).getByRole('button', { name: /^EDIT/ }));
  const again = screen.getByRole('dialog', { name: 'Edit team' });
  vi.mocked(listParticipants).mockReturnValue(new Promise(() => {})); // the retry is still loading
  await view.click(within(again).getByRole('button', { name: 'TRY AGAIN' }));
  expect(within(again).getByRole('button', { name: 'TRY AGAIN' })).toHaveAttribute('aria-busy', 'true');
  expect(within(again).queryByRole('combobox', { name: 'Mentor' })).not.toBeInTheDocument();
});

it('shows the server’s field errors next to their inputs, a list item’s on its list', async () => {
  vi.mocked(updateTeam).mockRejectedValue({ code: 'validation_failed', fields: { repoUrl: 'invalid', 'stack.1': 'too_long' } });
  const view = await renderPage();

  await view.click(within(rowOf('Rakia')).getByRole('button', { name: /^EDIT/ }));
  const dialog = screen.getByRole('dialog', { name: 'Edit team' });
  await view.type(within(dialog).getByRole('textbox', { name: 'Stack' }), '{Enter}Svelte');
  await view.click(within(dialog).getByRole('button', { name: 'SAVE' }));

  expect(await within(dialog).findByRole('alert')).toHaveTextContent('Some of the details are not valid');
  expect(within(dialog).getByRole('textbox', { name: 'GitHub repo' })).toHaveAccessibleDescription(/This isn’t filled in correctly/);
  expect(within(dialog).getByRole('textbox', { name: 'Stack' })).toHaveAccessibleDescription(/Too long/);
});

it('explains a full mentor and a taken name', async () => {
  vi.mocked(updateTeam).mockRejectedValueOnce(conflict('mentor_full')).mockRejectedValueOnce(conflict('team_name_taken'));
  const view = await renderPage();

  await view.click(within(rowOf('Five')).getByRole('button', { name: /^EDIT/ }));
  const dialog = screen.getByRole('dialog', { name: 'Edit team' });
  await view.selectOptions(within(dialog).getByRole('combobox', { name: 'Mentor' }), 'maria');
  await view.click(within(dialog).getByRole('button', { name: 'SAVE' }));
  expect(await within(dialog).findByRole('alert')).toHaveTextContent('This mentor has no free spots. Pick another one, or raise their limit under Mentors.');

  await view.click(within(dialog).getByRole('button', { name: 'SAVE' }));
  expect(await within(dialog).findByText('Another team already uses this name. Choose a different one.')).toBeInTheDocument();
});

it('deletes a team after confirming', async () => {
  const view = await renderPage();

  await view.click(within(rowOf('Solo')).getByRole('button', { name: /^DELETE/ }));
  const confirm = screen.getByRole('alertdialog', { name: 'Delete this team?' });
  expect(confirm).toHaveTextContent('its leaderboard result are deleted');
  expect(confirm).toHaveTextContent('Its 1 member stays, without a team');
  await view.click(within(confirm).getByRole('button', { name: 'DELETE' }));

  expect(deleteTeam).toHaveBeenCalledWith('solo');
});

it.each([
  ['DELETE', 'alertdialog', 'DELETE', deleteTeam],
  ['EDIT', 'dialog', 'SAVE', updateTeam],
])('on %s of an already deleted team, reloads the lists under the table too', async (open, role, confirm, call) => {
  vi.mocked(call).mockRejectedValue(conflict('not_found'));
  const view = await renderPage();
  vi.mocked(listTeams).mockResolvedValue(TEAMS.slice(0, 2));
  vi.mocked(getIncompleteTeams).mockResolvedValue({ ...INCOMPLETE, teams: [] });

  await view.click(within(rowOf('Solo')).getByRole('button', { name: new RegExp(`^${open}`) }));
  const dialog = screen.getByRole(role);
  if (call === updateTeam) await view.type(within(dialog).getByRole('textbox', { name: /Name/ }), 's');
  await view.click(within(dialog).getByRole('button', { name: confirm }));

  expect(await screen.findByText(/This no longer exists/)).toBeInTheDocument();
  expect(screen.queryByRole(role)).not.toBeInTheDocument();
  expect(await screen.findByText('No team has gaps')).toBeInTheDocument();
  expect(screen.queryByRole('cell', { name: 'Solo' })).not.toBeInTheDocument();
});

it('moves someone into a team, asking first when the server says that deletes their solo team', async () => {
  vi.mocked(addTeamMember).mockRejectedValueOnce(moveDeletesTeam('Solo')).mockRejectedValueOnce(moveDeletesTeam('Solo'));
  const view = await renderPage();

  await view.click(within(rowOf('Rakia')).getByRole('button', { name: 'MEMBERS' }));
  const dialog = screen.getByRole('dialog', { name: 'Members of Rakia' });
  await view.selectOptions(within(dialog).getByRole('combobox', { name: /Add a person/ }), 'sam');
  await view.click(within(dialog).getByRole('button', { name: 'ADD' }));
  const confirm = await screen.findByRole('alertdialog', { name: 'Move them and delete “Solo”?' });
  expect(confirm).toHaveTextContent('Sam is the only member of “Solo”, so moving them deletes that team and its project.');
  expect(addTeamMember).toHaveBeenCalledTimes(1);

  await view.click(within(confirm).getByRole('button', { name: 'CANCEL' }));
  expect(addTeamMember).toHaveBeenCalledTimes(1);
  await view.click(within(dialog).getByRole('button', { name: 'ADD' }));
  await view.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'MOVE' }));

  expect(addTeamMember).toHaveBeenLastCalledWith('rakia', 'sam', true);
  expect(await screen.findByText('Sam is now in “Rakia”.')).toBeInTheDocument();
  expect(listTeams).toHaveBeenCalledTimes(2); // one reload feeds the table, the dialog and the matching view
});

it.each([
  ['team_full', 'This team is already full.', 'A team has at most 5 members.'],
  ['leader_must_transfer', 'The leader has to hand the team over', 'This person leads a team with other members.'],
  ['already_in_team', 'This person is already in a team.', 'This person is already in this team.'],
])('explains %s when adding a member', async (code, title, fix) => {
  vi.mocked(addTeamMember).mockRejectedValue(conflict(code));
  const view = await renderPage();

  await view.click(within(rowOf('Five')).getByRole('button', { name: 'MEMBERS' }));
  const dialog = screen.getByRole('dialog', { name: 'Members of Five' });
  await view.selectOptions(within(dialog).getByRole('combobox', { name: /Add a person/ }), 'tina');
  await view.click(within(dialog).getByRole('button', { name: 'ADD' }));

  const toast = await screen.findByText(fix, { exact: false });
  expect(toast.closest('.ui-alert')).toHaveTextContent(title);
  expect(dialog).toBeInTheDocument();
  expect(listTeams).toHaveBeenCalledTimes(1); // nothing reloaded
});

it('closes the members dialog and reloads when the team was deleted meanwhile, for good', async () => {
  vi.mocked(addTeamMember).mockRejectedValue(conflict('not_found'));
  const view = await renderPage();
  await view.click(within(rowOf('Solo')).getByRole('button', { name: 'MEMBERS' }));
  const dialog = screen.getByRole('dialog', { name: 'Members of Solo' });
  vi.mocked(listTeams).mockResolvedValue(TEAMS.slice(0, 2));
  vi.mocked(getIncompleteTeams).mockResolvedValue({ ...INCOMPLETE, teams: [] });

  await view.selectOptions(within(dialog).getByRole('combobox', { name: /Add a person/ }), 'tina');
  await view.click(within(dialog).getByRole('button', { name: 'ADD' }));

  expect(await screen.findByText(/This no longer exists/)).toBeInTheDocument();
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  expect(screen.queryByRole('cell', { name: 'Solo' })).not.toBeInTheDocument();
  expect(screen.getByText('No team has gaps')).toBeInTheDocument();

  // A later failed reload doesn't bring the deleted team's dialog back
  vi.mocked(listParticipants).mockRejectedValueOnce(conflict('unknown_error'));
  await view.selectOptions(within(screen.getByRole('region', { name: 'Matching' })).getByRole('combobox', { name: 'Put in a team' }), 'rakia');
  await view.click(within(screen.getByRole('region', { name: 'Matching' })).getByRole('button', { name: 'ADD' }));
  await screen.findByText('We couldn’t load the people, tracks and mentors');
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});

it.each([
  ['adding someone deleted', 'tina', addTeamMember],
  ['removing someone who left', 'boris', removeTeamMember],
])('keeps the members dialog open and reloads it after %s meanwhile', async (_, id, call) => {
  vi.mocked(call).mockRejectedValue(conflict('not_found'));
  const view = await renderPage();
  await view.click(within(rowOf('Rakia')).getByRole('button', { name: 'MEMBERS' }));
  const dialog = screen.getByRole('dialog', { name: 'Members of Rakia' });
  vi.mocked(listTeams).mockResolvedValue([withoutBoris, TEAMS[1], TEAMS[2]]);
  vi.mocked(listParticipants).mockResolvedValue(USERS.filter((other) => other.id !== 'boris' && other.id !== 'tina'));

  if (call === addTeamMember) {
    await view.selectOptions(within(dialog).getByRole('combobox', { name: /Add a person/ }), id);
    await view.click(within(dialog).getByRole('button', { name: 'ADD' }));
  } else {
    await view.click(within(within(dialog).getAllByRole('listitem')[1]).getByRole('button', { name: 'REMOVE' }));
    await view.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'REMOVE' }));
  }

  expect(await screen.findByText(/This no longer exists/)).toBeInTheDocument();
  const select = within(dialog).getByRole('combobox', { name: /Add a person/ });
  await waitFor(() => expect(within(dialog).getAllByRole('listitem')).toHaveLength(1));
  expect(within(select).queryByRole('option', { name: /Tina/ })).not.toBeInTheDocument();
  expect(select).toHaveValue('');
  await waitFor(() => expect(select).toHaveFocus());
  expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
});

it('keeps the newest teams when an older reload answers late', async () => {
  const view = await renderPage();
  await view.click(within(rowOf('Rakia')).getByRole('button', { name: 'MEMBERS' }));
  const dialog = screen.getByRole('dialog', { name: 'Members of Rakia' });
  let answerLate;
  vi.mocked(listTeams).mockReturnValueOnce(new Promise((resolve) => (answerLate = resolve)));
  await view.click(within(within(dialog).getAllByRole('listitem')[1]).getByRole('button', { name: 'REMOVE' }));
  await view.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'REMOVE' }));
  await screen.findByText('Boris is no longer in “Rakia”.');

  vi.mocked(listTeams).mockResolvedValue([{ ...withoutBoris, name: 'Rakia Sofia' }, TEAMS[1], TEAMS[2]]);
  await view.selectOptions(within(dialog).getByRole('combobox', { name: /Add a person/ }), 'tina');
  await view.click(within(dialog).getByRole('button', { name: 'ADD' }));
  await screen.findByRole('cell', { name: 'Rakia Sofia' });

  answerLate(TEAMS);
  await waitFor(() => expect(screen.queryByRole('cell', { name: 'Rakia' })).not.toBeInTheDocument());
  expect(screen.getByRole('cell', { name: 'Rakia Sofia' })).toBeInTheDocument();
  expect(screen.getByRole('dialog', { name: 'Members of Rakia Sofia' })).toBeInTheDocument();
});

it('removes a member after confirming, and explains why the leader can’t be removed', async () => {
  vi.mocked(removeTeamMember).mockResolvedValueOnce(undefined).mockRejectedValueOnce(conflict('leader_must_transfer'));
  const view = await renderPage();

  await view.click(within(rowOf('Rakia')).getByRole('button', { name: 'MEMBERS' }));
  const dialog = screen.getByRole('dialog', { name: 'Members of Rakia' });
  const [leaderRow, boris] = within(dialog).getAllByRole('listitem');
  expect(leaderRow).toHaveTextContent('Ana LEADER');

  vi.mocked(listTeams).mockResolvedValue([withoutBoris, TEAMS[1], TEAMS[2]]);
  await view.click(within(boris).getByRole('button', { name: 'REMOVE' }));
  await view.click(within(screen.getByRole('alertdialog', { name: 'Remove this member?' })).getByRole('button', { name: 'REMOVE' }));
  expect(removeTeamMember).toHaveBeenCalledWith('rakia', 'boris');
  expect(await screen.findByText('Boris is no longer in “Rakia”.')).toBeInTheDocument();
  // The reload drops Boris's row with the button that had focus: focus stays in the dialog, so Esc still works
  await waitFor(() => expect(within(dialog).getByRole('combobox', { name: /Add a person/ })).toHaveFocus());

  await view.click(within(leaderRow).getByRole('button', { name: 'REMOVE' }));
  await view.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'REMOVE' }));
  expect(await screen.findByText(/To remove the leader, edit the team and make another member its leader first/)).toBeInTheDocument();
  expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();

  await view.keyboard('{Escape}');
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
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
  expect(addTeamMember).toHaveBeenCalledWith('solo', 'tina', false);
  expect(await screen.findByText('Tina is now in “Solo”.')).toBeInTheDocument();
});

it('keeps focus in the column of people without a team when a person leaves it', async () => {
  const teamless = (id, name) => ({ id, name, email: `${id}@example.test`, school: null, grade: null, skills: [] });
  const [tina, vera] = [teamless('tina', 'Tina'), teamless('vera', 'Vera')];
  vi.mocked(getIncompleteTeams)
    .mockResolvedValueOnce({ ...INCOMPLETE, teamlessParticipants: [tina, vera] })
    .mockResolvedValueOnce({ ...INCOMPLETE, teamlessParticipants: [vera] })
    .mockResolvedValue({ ...INCOMPLETE, teamlessParticipants: [] });
  const view = await renderPage();
  const card = (name) => within(screen.getByRole('region', { name: 'Matching' })).getByRole('heading', { name }).closest('li');

  await view.selectOptions(within(card('Tina')).getByRole('combobox', { name: 'Put in a team' }), 'solo');
  await view.click(within(card('Tina')).getByRole('button', { name: 'ADD' }));
  await waitFor(() => expect(within(card('Vera')).getByRole('combobox', { name: 'Put in a team' })).toHaveFocus());

  await view.selectOptions(within(card('Vera')).getByRole('combobox', { name: 'Put in a team' }), 'solo');
  await view.click(within(card('Vera')).getByRole('button', { name: 'ADD' }));
  const column = (await screen.findByText('Everyone is in a team')).closest('div[tabindex="-1"]');
  await waitFor(() => expect(column).toHaveFocus());
});

it('asks before a matched person’s new team is deleted, naming it, and sends the answer', async () => {
  // Tina made a team after this list loaded, so the list can't tell
  vi.mocked(addTeamMember).mockRejectedValueOnce(moveDeletesTeam('Tina’s team'));
  const view = await renderPage();
  const tina = within(screen.getByRole('region', { name: 'Matching' })).getByRole('heading', { name: 'Tina' }).closest('li');
  await view.selectOptions(within(tina).getByRole('combobox', { name: 'Put in a team' }), 'solo');

  await view.click(within(tina).getByRole('button', { name: 'ADD' }));
  const question = await screen.findByRole('alertdialog', { name: 'Move them and delete “Tina’s team”?' });
  expect(addTeamMember).toHaveBeenCalledTimes(1);
  await view.click(within(question).getByRole('button', { name: 'CANCEL' }));
  expect(addTeamMember).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();

  vi.mocked(addTeamMember).mockRejectedValueOnce(moveDeletesTeam('Tina’s team'));
  await view.click(within(tina).getByRole('button', { name: 'ADD' }));
  await view.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'MOVE' }));
  expect(addTeamMember).toHaveBeenLastCalledWith('solo', 'tina', true);
  expect(await screen.findByText('Tina is now in “Solo”.')).toBeInTheDocument();
});

it('reloads the matching view when the person or the team was deleted meanwhile, but not on other errors', async () => {
  vi.mocked(addTeamMember).mockRejectedValueOnce(conflict('team_full')).mockRejectedValueOnce(conflict('not_found'));
  const view = await renderPage();
  const tina = within(screen.getByRole('region', { name: 'Matching' })).getByRole('heading', { name: 'Tina' }).closest('li');
  await view.selectOptions(within(tina).getByRole('combobox', { name: 'Put in a team' }), 'solo');

  await view.click(within(tina).getByRole('button', { name: 'ADD' }));
  expect(await screen.findByText(/A team has at most 5 members/)).toBeInTheDocument();
  expect(listTeams).toHaveBeenCalledTimes(1);

  vi.mocked(getIncompleteTeams).mockResolvedValue({ ...INCOMPLETE, teamlessParticipants: [] });
  await view.click(within(tina).getByRole('button', { name: 'ADD' }));
  expect(await screen.findByText(/This no longer exists/)).toBeInTheDocument();
  expect(await screen.findByText('Everyone is in a team')).toBeInTheDocument();
  expect(tina).not.toBeInTheDocument();
});

it('starts a person’s choice over when the chosen team fills up meanwhile', async () => {
  const view = await renderPage();
  const tina = within(screen.getByRole('region', { name: 'Matching' })).getByRole('heading', { name: 'Tina' }).closest('li');
  await view.selectOptions(within(tina).getByRole('combobox', { name: 'Put in a team' }), 'solo');

  // Someone else fills Solo; any member change reloads the page's lists
  const fullSolo = { ...TEAMS[2], members: ['sam', 'x1', 'x2', 'x3', 'x4'].map((id) => member(id, id.toUpperCase())) };
  vi.mocked(listTeams).mockResolvedValue([withoutBoris, TEAMS[1], fullSolo]);
  await view.click(within(rowOf('Rakia')).getByRole('button', { name: 'MEMBERS' }));
  const dialog = screen.getByRole('dialog', { name: 'Members of Rakia' });
  await view.click(within(within(dialog).getAllByRole('listitem')[1]).getByRole('button', { name: 'REMOVE' }));
  await view.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'REMOVE' }));
  await waitFor(() => expect(within(dialog).getByText('1/5 members.', { exact: false })).toBeInTheDocument());
  await view.keyboard('{Escape}');

  const select = within(tina).getByRole('combobox', { name: 'Put in a team' });
  expect(select).toHaveValue('');
  expect(within(tina).getByRole('button', { name: 'ADD' })).toBeDisabled();
  await view.selectOptions(select, 'rakia');
  expect(within(tina).getByRole('button', { name: 'ADD' })).toBeEnabled();
});

it.each([
  ['EDIT', () => within(rowOf('Rakia')).getByRole('button', { name: /^EDIT/ }), 'Edit team', 'Track'],
  ['NEW TEAM', () => screen.getByRole('button', { name: 'NEW TEAM' }), 'New team', /Leader/],
])('keeps focus inside the %s form through TRY AGAIN, so Esc still closes it', async (label, opener, title, firstList) => {
  vi.mocked(listParticipants).mockRejectedValueOnce(conflict('unknown_error'));
  const view = userEvent.setup();
  render(<ToastProvider><AdminTeamsPage /></ToastProvider>);
  await screen.findByRole('cell', { name: 'Rakia' });
  await screen.findByText('We couldn’t load the people, tracks and mentors');
  await view.click(opener());
  const dialog = screen.getByRole('dialog', { name: title });
  let finishLoading;
  vi.mocked(listParticipants).mockReturnValue(new Promise((resolve) => (finishLoading = resolve)));

  const retry = within(dialog).getByRole('button', { name: 'TRY AGAIN' });
  await view.click(retry);
  expect(retry).toHaveFocus();
  expect(retry).toHaveAttribute('aria-busy', 'true');

  finishLoading(USERS);
  await waitFor(() => expect(within(dialog).getByRole('combobox', { name: firstList })).toHaveFocus());
  await view.keyboard('{Escape}');
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});

it('announces a TRY AGAIN that fails the same way again, keeping focus on the button', async () => {
  vi.mocked(listParticipants).mockRejectedValue(conflict('unknown_error'));
  const view = userEvent.setup();
  render(<ToastProvider><AdminTeamsPage /></ToastProvider>);
  const alert = (await screen.findByText('We couldn’t load the people, tracks and mentors')).closest('[role="alert"]');
  const reason = alert.querySelector('.ui-state__text');
  const retry = within(alert).getByRole('button', { name: 'TRY AGAIN' });
  let fail;
  vi.mocked(listParticipants).mockReturnValue(new Promise((resolve, reject) => (fail = reject)));

  await view.click(retry);
  expect(alert.querySelector('.ui-state__text')).toBeNull();
  fail(conflict('unknown_error'));

  // The reason comes back as a new element in the same alert, which screen readers announce
  await waitFor(() => expect(alert.querySelector('.ui-state__text')).not.toBeNull());
  expect(alert.querySelector('.ui-state__text')).not.toBe(reason);
  expect(within(alert).getByRole('button', { name: 'TRY AGAIN' })).toBe(retry);
  expect(retry).toHaveFocus();
});

async function removeBorisAndFailTheReload(view) {
  await view.click(within(rowOf('Rakia')).getByRole('button', { name: 'MEMBERS' }));
  const dialog = screen.getByRole('dialog', { name: 'Members of Rakia' });
  vi.mocked(listParticipants).mockRejectedValueOnce(conflict('unknown_error'));
  await view.click(within(within(dialog).getAllByRole('listitem')[1]).getByRole('button', { name: 'REMOVE' }));
  await view.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'REMOVE' }));
  await within(dialog).findByRole('alert');
  return dialog;
}

it('keeps the members dialog open when the reload after a change fails, until TRY AGAIN loads it', async () => {
  const view = await renderPage();
  const dialog = await removeBorisAndFailTheReload(view);

  expect(within(dialog).getByRole('alert')).toHaveTextContent('We couldn’t load the people, tracks and mentors');
  expect(within(dialog).queryByRole('listitem')).not.toBeInTheDocument(); // the old members would be wrong
  const retry = within(dialog).getByRole('button', { name: 'TRY AGAIN' });
  await waitFor(() => expect(retry).toHaveFocus());

  vi.mocked(listTeams).mockResolvedValue([withoutBoris, TEAMS[1], TEAMS[2]]);
  await view.click(retry);
  await waitFor(() => expect(within(dialog).getByRole('combobox', { name: /Add a person/ })).toHaveFocus());
  expect(within(dialog).getAllByRole('listitem')).toHaveLength(1);
});

it('doesn’t reopen a members dialog closed after a failed reload', async () => {
  const view = await renderPage();
  await removeBorisAndFailTheReload(view);

  await view.keyboard('{Escape}');
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  await view.click(screen.getByRole('button', { name: 'TRY AGAIN' }));
  await screen.findByRole('heading', { name: 'Matching' });
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});

it('drops a question asked on the old lists when the reload fails, rather than asking it again later', async () => {
  const view = await renderPage();
  await view.click(within(rowOf('Rakia')).getByRole('button', { name: 'MEMBERS' }));
  const dialog = screen.getByRole('dialog', { name: 'Members of Rakia' });
  let failLoading;
  vi.mocked(listParticipants).mockReturnValueOnce(new Promise((resolve, reject) => (failLoading = reject)));
  await view.click(within(within(dialog).getAllByRole('listitem')[1]).getByRole('button', { name: 'REMOVE' }));
  await view.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'REMOVE' }));
  // While that reload is still going, the admin starts a move that would delete “Solo”
  vi.mocked(addTeamMember).mockRejectedValueOnce(moveDeletesTeam('Solo'));
  await view.selectOptions(within(dialog).getByRole('combobox', { name: /Add a person/ }), 'sam');
  await view.click(within(dialog).getByRole('button', { name: 'ADD' }));
  await screen.findByRole('alertdialog', { name: 'Move them and delete “Solo”?' });

  failLoading(conflict('unknown_error'));
  const retry = await within(dialog).findByRole('button', { name: 'TRY AGAIN' });
  expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  await waitFor(() => expect(retry).toHaveFocus());

  await view.click(retry);
  const select = await within(dialog).findByRole('combobox', { name: /Add a person/ });
  expect(select).toHaveValue('');
  expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
});

it('sends a new request when the table’s TRY AGAIN follows a failed load', async () => {
  vi.mocked(listTeams).mockRejectedValueOnce(conflict('unknown_error'));
  const view = userEvent.setup();
  render(<ToastProvider><AdminTeamsPage /></ToastProvider>);
  const alert = (await screen.findByText('We couldn’t load the list')).closest('[role="alert"]');
  expect(listTeams).toHaveBeenCalledTimes(1);

  await view.click(within(alert).getByRole('button', { name: 'TRY AGAIN' }));

  expect(await screen.findByRole('cell', { name: 'Rakia' })).toBeInTheDocument();
  expect(listTeams).toHaveBeenCalledTimes(2);
});

it('drops a question that arrives after a reload that failed, instead of opening it over the error', async () => {
  const view = await renderPage();
  await view.click(within(rowOf('Rakia')).getByRole('button', { name: 'MEMBERS' }));
  const dialog = screen.getByRole('dialog', { name: 'Members of Rakia' });
  let failLoading;
  let refuse;
  vi.mocked(listParticipants).mockReturnValueOnce(new Promise((resolve, reject) => (failLoading = reject)));
  await view.click(within(within(dialog).getAllByRole('listitem')[1]).getByRole('button', { name: 'REMOVE' }));
  await view.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'REMOVE' }));
  vi.mocked(addTeamMember).mockReturnValueOnce(new Promise((resolve, reject) => (refuse = reject)));
  await view.selectOptions(within(dialog).getByRole('combobox', { name: /Add a person/ }), 'sam');
  await view.click(within(dialog).getByRole('button', { name: 'ADD' }));
  failLoading(conflict('unknown_error'));
  const retry = await within(dialog).findByRole('button', { name: 'TRY AGAIN' });

  refuse(moveDeletesTeam('Solo'));
  await waitFor(() => expect(addTeamMember).toHaveBeenCalledTimes(1));
  await waitFor(() => expect(within(dialog).getByRole('button', { name: 'TRY AGAIN' })).toBe(retry));
  expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  await view.click(retry);
  expect(await within(dialog).findByRole('combobox', { name: /Add a person/ })).toHaveValue('');
  expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
});
