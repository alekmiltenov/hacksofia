import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, it, vi } from 'vitest';
import { listLogEntries, listUsers } from '../../api/adminApi.js';
import i18n from '../../i18n/i18n.js';
import AdminLogPage from './AdminLogPage.jsx';

vi.mock('../../api/adminApi.js', () => ({ listLogEntries: vi.fn(), listUsers: vi.fn() }));

const USERS = [{ id: 'u1', name: 'Ana', teamId: 'tm1', teamName: 'Rakia' }];

// Newest first, as the API sends them
const ENTRIES = [
  {
    id: 'e3',
    adminId: 'a1',
    adminName: 'Alek',
    action: 'user.update',
    targetType: 'user',
    targetId: 'u1',
    before: { phone: '+359888000001', school: 'SMG' },
    after: { phone: '+359888000002', school: 'SMG' },
    createdAt: '2027-02-01T12:00:00.000Z',
  },
  {
    id: 'e2',
    adminId: 'a2',
    adminName: null,
    action: 'team.update',
    targetType: 'team',
    targetId: 'tm1',
    before: { id: 'tm1', name: 'Rakiya', leaderId: 'u1' },
    after: { id: 'tm1', name: 'Rakia', leaderId: 'u1' },
    createdAt: '2027-01-31T12:00:00.000Z',
  },
  {
    id: 'e1',
    adminId: 'a1',
    adminName: 'Alek',
    action: 'team.create',
    targetType: 'team',
    targetId: 'tm2',
    before: null,
    after: { id: 'tm2', name: 'Banitsa', leaderId: 'u1' },
    createdAt: '2027-01-30T12:00:00.000Z',
  },
];

const entries = () => screen.queryAllByRole('listitem');
const titles = () => entries().map((entry) => entry.querySelector('.admin-log__what').textContent);
const filter = (name) => screen.getByRole('combobox', { name });

beforeEach(async () => {
  await i18n.changeLanguage('en');
  vi.mocked(listLogEntries).mockReset().mockResolvedValue(ENTRIES);
  vi.mocked(listUsers).mockReset().mockResolvedValue(USERS);
});

it('lists every entry newest first with admin, action, target and Sofia time', async () => {
  render(<AdminLogPage />);
  await screen.findByRole('list');

  expect(titles()).toEqual(['Account edited Account · Ana', 'Team edited Team · Rakia', 'Team created Team · Banitsa']);
  expect(entries()[0]).toHaveTextContent('by Alek · 1 Feb 2027, 14:00');
  expect(entries()[1]).toHaveTextContent('by deleted account (a2)');
});

it('shows an admin whose profile has no name yet as unnamed', async () => {
  vi.mocked(listLogEntries).mockResolvedValue([{ ...ENTRIES[0], adminName: '' }]);
  render(<AdminLogPage />);
  await screen.findByRole('list');

  expect(entries()[0]).toHaveTextContent('by Unnamed hacker · 1 Feb 2027, 14:00');
});

it('shows the before/after only when asked, and only of what changed', async () => {
  const user = userEvent.setup();
  render(<AdminLogPage />);
  await screen.findByRole('list');
  expect(screen.queryByRole('table')).not.toBeInTheDocument();

  const toggle = within(entries()[0]).getByRole('button', { name: 'SHOW CHANGES' });
  await user.click(toggle);
  const rows = within(screen.getByRole('table', { name: 'Account edited: Account · Ana' })).getAllByRole('row').slice(1);
  expect(rows).toHaveLength(1);
  expect(within(rows[0]).getAllByRole('cell').map((cell) => cell.textContent)).toEqual(['phone', '+359888000001', '+359888000002']);
  expect(toggle).toHaveAttribute('aria-expanded', 'true');

  await user.click(toggle);
  expect(screen.queryByRole('table')).not.toBeInTheDocument();
});

it('names the ids a snapshot refers to, but keeps its own id', async () => {
  const user = userEvent.setup();
  render(<AdminLogPage />);
  await screen.findByRole('list');
  await user.click(within(entries()[2]).getByRole('button', { name: 'SHOW CHANGES' }));

  const rows = within(screen.getByRole('table')).getAllByRole('row').slice(1);
  expect(rows.map((row) => within(row).getAllByRole('cell')[2].textContent)).toEqual(['tm2', 'Ana', 'Banitsa']);
});

it('says who was added to a team', async () => {
  vi.mocked(listLogEntries).mockResolvedValue([
    { ...ENTRIES[1], action: 'team.member_add', before: { userId: 'u1', teamId: null }, after: { userId: 'u1', teamId: 'tm1' } },
  ]);
  const user = userEvent.setup();
  render(<AdminLogPage />);
  await user.click(await screen.findByRole('button', { name: 'SHOW CHANGES' }));

  const rows = within(screen.getByRole('table', { name: 'Member added: Team · Rakia' })).getAllByRole('row').slice(1);
  expect(rows.map((row) => within(row).getAllByRole('cell').map((cell) => cell.textContent))).toEqual([
    ['teamId', '—', 'Rakia'],
    ['userId', 'Ana', 'Ana'],
  ]);
});

it('explains an erased edit and a deleted account in Bulgarian', async () => {
  await i18n.changeLanguage('bg');
  vi.mocked(listUsers).mockResolvedValue([]);
  vi.mocked(listLogEntries).mockResolvedValue([
    { ...ENTRIES[0], before: { name: '[deleted]' }, after: { name: '[deleted]' } },
  ]);
  const user = userEvent.setup();
  render(<AdminLogPage />);
  await screen.findByRole('list');
  expect(titles()).toEqual(['Редактиран профил Профил · изтрит профил (u1)']);
  await user.click(screen.getByRole('button', { name: 'ПОКАЖИ ПРОМЕНИТЕ' }));

  expect(screen.getByText(/не може да се покаже какво се е променило/)).toBeInTheDocument();
  expect(screen.getAllByRole('cell', { name: 'изтрито с профила' })).toHaveLength(2);
  expect(entries()[0]).not.toHaveTextContent('[deleted]');
});

it('filters by action, target and admin, together', async () => {
  const user = userEvent.setup();
  render(<AdminLogPage />);
  await screen.findByRole('list');

  await user.selectOptions(filter('Action'), 'team.create');
  expect(titles()).toEqual(['Team created Team · Banitsa']);
  await user.selectOptions(filter('Action'), '');

  await user.selectOptions(filter('Target'), 'Team (all)');
  expect(titles()).toEqual(['Team edited Team · Rakia', 'Team created Team · Banitsa']);
  await user.selectOptions(filter('Target'), 'Team · Rakia');
  expect(titles()).toEqual(['Team edited Team · Rakia']);

  await user.selectOptions(filter('Admin'), 'Alek');
  expect(entries()).toHaveLength(0);
  expect(screen.getByText('No entries match the filters')).toBeInTheDocument();
  expect(screen.getByRole('status')).toHaveTextContent('0 entries');

  await user.selectOptions(filter('Target'), '');
  expect(titles()).toEqual(['Account edited Account · Ana', 'Team created Team · Banitsa']);
  expect(screen.getByRole('status')).toHaveTextContent('2 entries');
});

it('keeps nothing from the log in the browser’s storage', async () => {
  const setItem = vi.spyOn(Storage.prototype, 'setItem');
  const user = userEvent.setup();
  render(<AdminLogPage />);
  await screen.findByRole('list');
  await user.click(within(entries()[0]).getByRole('button', { name: 'SHOW CHANGES' }));

  expect(setItem).not.toHaveBeenCalled();
  setItem.mockRestore();
});

it('says so when nothing was changed yet', async () => {
  vi.mocked(listLogEntries).mockResolvedValue([]);
  render(<AdminLogPage />);

  expect(await screen.findByText('Nothing has been changed yet')).toBeInTheDocument();
});

it('explains a failed load and tries again', async () => {
  vi.mocked(listLogEntries).mockRejectedValueOnce({ code: 'forbidden' });
  const user = userEvent.setup();
  render(<AdminLogPage />);

  expect(await screen.findByRole('alert')).toHaveTextContent('You don’t have permission to do this. Reload the page. If you think this is a mistake, write to the organizers.');
  await user.click(screen.getByRole('button', { name: 'TRY AGAIN' }));
  expect(await screen.findByRole('list')).toBeInTheDocument();
});

// One run of the repo snapshot, as the timer logs it (server/API.md, POST /api/admin/snapshot)
const SNAPSHOT_RUN = {
  id: 's1',
  adminId: 'system',
  adminName: null,
  action: 'snapshot.run',
  targetType: 'snapshot',
  targetId: '2027-02-01T16:00:00.000Z',
  before: null,
  after: {
    deadline: '2027-02-01T16:00:00.000Z',
    recorded: 3,
    withoutRepo: 1,
    failed: [
      { teamId: 'tm1', name: 'Rakia', reason: 'repo_not_found' },
      { teamId: 'tm2', name: 'Banitsa', reason: 'no_commits' },
      { teamId: 'tm3', name: 'Lyutenitsa', reason: 'rate_limited' },
      { teamId: 'tm4', name: 'Shopska', reason: 'github_error' },
    ],
    replaced: [{ teamId: 'tm5', name: 'Tarator', sha: 'b'.repeat(40) }],
  },
  createdAt: '2027-02-01T16:01:00.000Z',
};

async function renderSnapshotRun(language, entry = SNAPSHOT_RUN) {
  await i18n.changeLanguage(language);
  vi.mocked(listLogEntries).mockResolvedValue([entry]);
  render(<AdminLogPage />);
  await screen.findByRole('list');
}

// The "after" cell of one field, with the entry's changes open
async function afterCell(field) {
  await userEvent.setup().click(screen.getByRole('button', { name: /SHOW CHANGES|ПОКАЖИ ПРОМЕНИТЕ/ }));
  const row = within(screen.getByRole('table'))
    .getAllByRole('row')
    .find((candidate) => candidate.textContent.startsWith(field));
  return within(row).getAllByRole('cell')[2];
}

it.each([
  ['en', 'automatic'],
  ['bg', 'автоматично'],
])('says an automatic run was automatic, not a deleted account (%s)', async (language, word) => {
  await renderSnapshotRun(language);

  expect(entries()[0].querySelector('.admin-log__who').textContent).toMatch(new RegExp(`^${word} · `));
  expect(entries()[0]).not.toHaveTextContent(/system|deleted account|изтрит профил/);
  expect(screen.getByRole('option', { name: word })).toHaveValue('system');
});

it('names the admin who started a run by hand', async () => {
  await renderSnapshotRun('en', { ...SNAPSHOT_RUN, adminId: 'a1', adminName: 'Alek' });

  expect(entries()[0].querySelector('.admin-log__who').textContent).toMatch(/^by Alek · /);
});

it.each([
  ['en', 'Repo snapshot taken', 'Snapshot · ', 'Snapshot (all)'],
  ['bg', 'Направена снимка на хранилищата', 'Снимка · ', 'Снимка (всички)'],
])('labels the snapshot action and target (%s)', async (language, action, target, all) => {
  await renderSnapshotRun(language);

  expect(titles()[0].startsWith(`${action} ${target}`)).toBe(true);
  expect(screen.getByRole('option', { name: action })).toBeInTheDocument();
  expect(screen.getByRole('option', { name: all })).toBeInTheDocument();
});

it('shows the deadline in Sofia time everywhere, never as an ISO date', async () => {
  await renderSnapshotRun('en');

  expect(titles()).toEqual(['Repo snapshot taken Snapshot · 1 Feb 2027, 18:00']);
  expect(await afterCell('deadline')).toHaveTextContent('1 Feb 2027, 18:00');
  expect(document.body).not.toHaveTextContent('2027-02-01T');
});

it.each([
  [
    'en',
    [
      'Rakia: repository missing or private',
      'Banitsa: no commit before the deadline',
      'Lyutenitsa: GitHub request limit reached',
      'Shopska: GitHub error',
    ],
  ],
  [
    'bg',
    [
      'Rakia: хранилището липсва или е частно',
      'Banitsa: няма комит преди крайния срок',
      'Lyutenitsa: достигнат е лимитът за заявки към GitHub',
      'Shopska: грешка от GitHub',
    ],
  ],
])('lists the failed teams by name with the reason (%s)', async (language, lines) => {
  await renderSnapshotRun(language);

  const items = within(await afterCell('failed')).getAllByRole('listitem');
  expect(items.map((item) => item.textContent)).toEqual(lines);
});

it('shows a dash, not [], when every team was recorded', async () => {
  await renderSnapshotRun('en', { ...SNAPSHOT_RUN, after: { ...SNAPSHOT_RUN.after, failed: [] } });

  expect(await afterCell('failed')).toHaveTextContent(/^—$/);
});

it.each([
  ['en', 'Tarator: was bbbbbbb'],
  ['bg', 'Tarator: беше bbbbbbb'],
])('lists the replaced commits by team with a short sha (%s)', async (language, line) => {
  await renderSnapshotRun(language);

  const items = within(await afterCell('replaced')).getAllByRole('listitem');
  expect(items.map((item) => item.textContent)).toEqual([line]);
});

it('shows a dash when a run replaced no commit', async () => {
  await renderSnapshotRun('en', { ...SNAPSHOT_RUN, after: { ...SNAPSHOT_RUN.after, replaced: [] } });

  expect(await afterCell('replaced')).toHaveTextContent(/^—$/);
});

it('shows a new order of one team’s results by award, with a short id when there is none', async () => {
  await i18n.changeLanguage('en');
  vi.mocked(listLogEntries).mockResolvedValue([
    {
      id: 'e9',
      adminId: 'a1',
      adminName: 'Alek',
      action: 'leaderboard.reorder',
      targetType: 'leaderboard',
      targetId: 'results',
      before: { teamIds: ['tm1', 'tm1'], resultIds: ['r1', 'r2-without-an-award-id'] },
      after: { teamIds: ['tm1', 'tm1'], resultIds: ['r2-without-an-award-id', 'r1'] },
      createdAt: '2027-02-02T12:00:00.000Z',
    },
    {
      id: 'e8',
      adminId: 'a1',
      adminName: 'Alek',
      action: 'result.create',
      targetType: 'result',
      targetId: 'r1',
      before: null,
      after: { id: 'r1', teamId: 'tm1', awardBg: 'Златен', order: 1 },
      createdAt: '2027-02-02T11:00:00.000Z',
    },
  ]);
  render(<AdminLogPage />);
  await screen.findByRole('list');

  await userEvent.setup().click(screen.getAllByRole('button', { name: 'SHOW CHANGES' })[0]);
  const row = within(screen.getByRole('table'))
    .getAllByRole('row')
    .find((candidate) => candidate.textContent.startsWith('resultIds'));
  const [, before, after] = within(row).getAllByRole('cell');
  expect(before).toHaveTextContent('Златен, r2-witho');
  expect(after).toHaveTextContent('r2-witho, Златен');
  expect(document.body).not.toHaveTextContent('r2-without-an-award-id');
});
