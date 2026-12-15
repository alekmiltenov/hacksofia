import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { getIncompleteTeams, listTeams, runSnapshot } from '../../api/adminApi.js';
import i18n from '../../i18n/i18n.js';
import AdminDashboard from './AdminDashboard.jsx';

vi.mock('../../api/adminApi.js', async (importOriginal) => ({
  ...(await importOriginal()),
  getIncompleteTeams: vi.fn(),
  listTeams: vi.fn(),
  runSnapshot: vi.fn(),
}));

// The admins have complete profiles too, but they aren't counted
const USERS = [
  { role: 'participant', isProfileComplete: true },
  { role: 'participant', isProfileComplete: true },
  { role: 'participant', isProfileComplete: false },
  { role: 'admin', isProfileComplete: true },
  { role: 'master_admin', isProfileComplete: true },
];
const listUsersResponse = () => Promise.resolve(new Response(JSON.stringify({ users: USERS })));

// Each count is a <dt> label followed by its <dd> value
function counts() {
  const values = screen.getAllByRole('definition').map((value) => value.textContent);
  return Object.fromEntries(screen.getAllByRole('term').map((label, i) => [label.textContent, values[i]]));
}

async function confirmSnapshot(user) {
  await user.click(screen.getByRole('button', { name: 'RUN SNAPSHOT' }));
  const dialog = screen.getByRole('alertdialog');
  await user.click(within(dialog).getByRole('button', { name: 'RUN SNAPSHOT' }));
}

beforeAll(() => i18n.changeLanguage('en'));

afterEach(() => vi.unstubAllGlobals());

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn(listUsersResponse));
  vi.mocked(listTeams).mockReset().mockResolvedValue([{ id: 't1' }, { id: 't2' }]);
  vi.mocked(getIncompleteTeams).mockReset().mockResolvedValue({ teams: [{ id: 't2' }], teamlessParticipants: [{ id: 'u3' }] });
  vi.mocked(runSnapshot).mockReset();
});

it('counts participants without the admins, complete profiles, teams, teamless people and incomplete teams', async () => {
  render(<AdminDashboard />);

  await screen.findAllByText('3');
  expect(counts()).toEqual({
    Participants: '3',
    'Complete profiles': '2',
    Teams: '2',
    'Participants without a team': '1',
    'Teams with gaps': '1',
  });
  expect(screen.getByRole('link', { name: 'PARTICIPANTS · CSV' })).toHaveAttribute('href', expect.stringMatching(/\/admin\/export\/participants\.csv$/));
  expect(screen.getByRole('link', { name: 'TEAMS · CSV' })).toHaveAttribute('href', expect.stringMatching(/\/admin\/export\/teams\.csv$/));
});

it('explains a failed load and tries again', async () => {
  vi.mocked(fetch).mockResolvedValueOnce(new Response(JSON.stringify({ error: 'forbidden', message: 'No.' }), { status: 403 }));
  render(<AdminDashboard />);

  expect(await screen.findByRole('alert')).toHaveTextContent('You don’t have permission to do this. Reload the page. If you think this is a mistake, write to the organizers.');
  await userEvent.click(screen.getByRole('button', { name: 'TRY AGAIN' }));

  expect(await screen.findAllByText('3')).not.toHaveLength(0);
  expect(fetch).toHaveBeenCalledTimes(2);
});

it('asks before running the repo snapshot and cancels without calling the API', async () => {
  const user = userEvent.setup();
  render(<AdminDashboard />);

  await user.click(screen.getByRole('button', { name: 'RUN SNAPSHOT' }));
  const dialog = screen.getByRole('alertdialog');
  await user.click(within(dialog).getByRole('button', { name: 'CANCEL' }));

  expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  expect(runSnapshot).not.toHaveBeenCalled();
});

it('runs the repo snapshot and shows the recorded count', async () => {
  vi.mocked(runSnapshot).mockResolvedValue({
    deadline: '2027-02-08T12:00:00.000Z',
    recorded: 3,
    withoutRepo: 1,
    failed: [],
    replaced: [],
  });
  const user = userEvent.setup();
  render(<AdminDashboard />);

  await confirmSnapshot(user);

  const status = await screen.findByRole('status');
  expect(status).toHaveTextContent('3 teams recorded · 1 team without a repo');
  expect(status).not.toHaveTextContent('replaced');
  expect(screen.queryByRole('list')).not.toBeInTheDocument();
});

it('lists failed teams with each translated reason', async () => {
  vi.mocked(runSnapshot).mockResolvedValue({
    deadline: '2027-02-08T12:00:00.000Z',
    recorded: 1,
    withoutRepo: 0,
    replaced: [{ teamId: 't9', name: 'Old Team', sha: 'b'.repeat(40) }],
    failed: [
      { teamId: 't1', name: 'Missing Repo Team', reason: 'repo_not_found' },
      { teamId: 't2', name: 'Empty Repo Team', reason: 'no_commits' },
      { teamId: 't3', name: 'Throttled Team', reason: 'rate_limited' },
      { teamId: 't4', name: 'Broken GitHub Team', reason: 'github_error' },
    ],
  });
  const user = userEvent.setup();
  render(<AdminDashboard />);

  await confirmSnapshot(user);

  const status = await screen.findByRole('status');
  expect(status).toHaveTextContent('1 team recorded · 0 teams without a repo');
  expect(status).toHaveTextContent('4 teams not recorded');
  expect(status).toHaveTextContent('1 team’s earlier commit replaced');
  expect(within(status).getAllByRole('listitem').map((row) => row.textContent)).toEqual([
    'Missing Repo Team: repository missing or private',
    'Empty Repo Team: no commit before the deadline',
    'Throttled Team: GitHub request limit reached',
    'Broken GitHub Team: GitHub error',
  ]);
});

it('starts one run when the confirm button is clicked twice while it is running', async () => {
  vi.mocked(runSnapshot).mockReturnValue(new Promise(() => {}));
  const user = userEvent.setup();
  render(<AdminDashboard />);

  await confirmSnapshot(user);
  await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'RUN SNAPSHOT' }));

  expect(runSnapshot).toHaveBeenCalledTimes(1);
});

it.each([
  ['submission_deadline_not_set', 'Set a submission deadline in Settings first.'],
  ['submission_deadline_not_passed', 'The submission deadline hasn’t passed yet. Try again after it.'],
  ['submission_deadline_changed', 'The submission deadline changed while the snapshot was running, so nothing was saved. Try again.'],
  ['too_many_requests', 'Too many attempts. Please wait a while and try again.'],
])('shows the translated error when runSnapshot fails with %s', async (code, message) => {
  vi.mocked(runSnapshot).mockRejectedValueOnce({ code });
  const user = userEvent.setup();
  render(<AdminDashboard />);

  await confirmSnapshot(user);

  expect(await screen.findByRole('alert')).toHaveTextContent(message);
});

it('renders snapshot labels and reasons in Bulgarian', async () => {
  vi.mocked(runSnapshot).mockResolvedValueOnce({
    deadline: '2027-02-08T12:00:00.000Z',
    recorded: 1,
    withoutRepo: 1,
    failed: [{ teamId: 't1', name: 'Отбор 1', reason: 'no_commits' }],
    replaced: [{ teamId: 't2', name: 'Отбор 2', sha: 'b'.repeat(40) }],
  });
  await i18n.changeLanguage('bg');
  try {
    const user = userEvent.setup();
    render(<AdminDashboard />);

    await user.click(screen.getByRole('button', { name: 'НАПРАВИ СНИМКА' }));
    const dialog = screen.getByRole('alertdialog');
    await user.click(within(dialog).getByRole('button', { name: 'НАПРАВИ СНИМКА' }));

    const status = await screen.findByRole('status');
    expect(status).toHaveTextContent('1 отбор със записан комит · 1 отбор без хранилище');
    expect(status).toHaveTextContent('Отбор 1: няма комит преди крайния срок');
    expect(status).toHaveTextContent('Заменен е по-ранният комит на 1 отбор');
  } finally {
    await i18n.changeLanguage('en');
  }
});
