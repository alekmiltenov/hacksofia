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
    after: { name: 'Banitsa' },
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

it('shows the before/after only when asked, and marks the changed fields', async () => {
  const user = userEvent.setup();
  render(<AdminLogPage />);
  await screen.findByRole('list');
  expect(screen.queryByRole('table')).not.toBeInTheDocument();

  const toggle = within(entries()[0]).getByRole('button', { name: 'SHOW CHANGES' });
  await user.click(toggle);
  const rows = within(screen.getByRole('table', { name: 'Account edited: Account · Ana' })).getAllByRole('row').slice(1);
  const cells = (row) => within(row).getAllByRole('cell').map((cell) => cell.textContent);

  expect(rows.map(cells)).toEqual([
    ['phoneCHANGED', '+359888000001', '+359888000002'],
    ['school', 'SMG', 'SMG'],
  ]);
  expect(rows[0].querySelector('.admin-log__changed')).not.toBeNull();
  expect(rows[1].querySelector('.admin-log__changed')).toBeNull();
  expect(toggle).toHaveAttribute('aria-expanded', 'true');

  await user.click(toggle);
  expect(screen.queryByRole('table')).not.toBeInTheDocument();
});

it('names the ids a snapshot refers to, but keeps its own id', async () => {
  const user = userEvent.setup();
  render(<AdminLogPage />);
  await screen.findByRole('list');
  await user.click(within(entries()[1]).getByRole('button', { name: 'SHOW CHANGES' }));

  const rows = within(screen.getByRole('table')).getAllByRole('row').slice(1);
  expect(rows.map((row) => within(row).getAllByRole('cell')[2].textContent)).toEqual(['tm1', 'Ana', 'Rakia']);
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

  expect(await screen.findByRole('alert')).toHaveTextContent('You don’t have permission to do this.');
  await user.click(screen.getByRole('button', { name: 'TRY AGAIN' }));
  expect(await screen.findByRole('list')).toBeInTheDocument();
});
