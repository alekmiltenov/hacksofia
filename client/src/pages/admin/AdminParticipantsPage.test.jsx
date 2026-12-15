import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { deleteUser, listUsers, updateUser } from '../../api/adminApi.js';
import { useSession } from '../../hooks/useSession.jsx';
import i18n from '../../i18n/i18n.js';
import { ToastProvider } from '../../ui/Toast.jsx';
import AdminParticipantsPage from './AdminParticipantsPage.jsx';

vi.mock('../../api/adminApi.js', () => ({ listUsers: vi.fn(), updateUser: vi.fn(), deleteUser: vi.fn() }));
vi.mock('../../hooks/useSession.jsx', () => ({ useSession: vi.fn() }));

const USER = {
  id: 'u1',
  name: 'Ana Petrova',
  email: 'ana@example.test',
  school: 'SMG',
  grade: '11',
  skills: ['frontend', 'design'],
  github: 'ana-p',
  bio: null,
  avatar: 'v1.drawing',
  tshirtSize: 'M',
  allergies: 'Peanuts',
  phone: '+359888123456',
  termsVersion: '2026-12-15',
  termsAcceptedAt: '2027-01-10T10:00:00.000Z',
  allergiesConsentAt: '2027-01-11T10:00:00.000Z',
  locale: 'bg',
  role: 'participant',
  teamId: 't1',
  teamName: 'Rakia',
  createdAt: '2027-01-10T10:00:00.000Z',
  isProfileComplete: true,
};
const USERS = [
  USER,
  { ...USER, id: 'u2', name: null, email: 'new@example.test', school: null, grade: null, skills: [], github: null, avatar: null,
    tshirtSize: null, allergies: null, phone: null, termsVersion: null, termsAcceptedAt: null, allergiesConsentAt: null, teamId: null, teamName: null, isProfileComplete: false },
  { ...USER, id: 'u3', name: 'Boris Admin', email: 'boris@example.test', grade: 'uni2', skills: ['backend'], tshirtSize: 'XL',
    role: 'admin', teamId: null, teamName: null },
  { ...USER, id: 'u4', name: 'Master', email: 'master@example.test', role: 'master_admin', teamId: null, teamName: null },
];

// The name cell's first line (the second is the GitHub username)
const names = () => screen.getAllByRole('row').slice(1).map((row) => within(row).getAllByRole('cell')[0].firstChild.textContent);
const rowOf = (name) => screen.getByRole('cell', { name: new RegExp(`^${name}(@|$)`) }).closest('tr');

async function openEdit(user, name) {
  await user.click(within(rowOf(name)).getByRole('button', { name: /^EDIT/ }));
  return screen.getByRole('dialog', { name: 'Edit participant' });
}

async function renderPage(role = 'master_admin') {
  vi.mocked(useSession).mockReturnValue({ user: { role } });
  render(<ToastProvider><AdminParticipantsPage /></ToastProvider>);
  await screen.findByRole('cell', { name: /^Ana Petrova/ });
}

beforeAll(() => i18n.changeLanguage('en'));

beforeEach(() => {
  vi.mocked(listUsers).mockReset().mockResolvedValue(USERS);
  vi.mocked(updateUser).mockReset().mockResolvedValue({});
  vi.mocked(deleteUser).mockReset().mockResolvedValue(undefined);
});

afterEach(() => {
  // Private details must never be kept in the browser
  expect(JSON.stringify({ ...localStorage })).not.toContain('example.test');
  expect(JSON.stringify({ ...sessionStorage })).not.toContain('example.test');
});

it('lets a long address break before the @ instead of widening the table', async () => {
  await renderPage();

  const email = within(rowOf('Ana Petrova')).getByText('ana@example.test');
  expect(email.innerHTML).toBe('ana<wbr>@example.test');
});

it('lists everyone with their private details, team, role and profile state', async () => {
  await renderPage();

  const ana = within(rowOf('Ana Petrova'));
  for (const text of ['@ana-p', 'ana@example.test', '+359888123456', 'Grade 11', 'Frontend, Design', 'Allergies: Peanuts', 'Rakia', 'Participant', 'COMPLETE']) {
    expect(ana.getByText(text, { exact: false })).toBeInTheDocument();
  }
  expect(ana.getByText('M')).toBeInTheDocument();
  expect(within(rowOf('Unnamed hacker')).getByText('No team')).toBeInTheDocument();
  expect(within(rowOf('Unnamed hacker')).getByText('INCOMPLETE')).toBeInTheDocument();
  expect(within(rowOf('Master')).getByText('Master admin')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /NEW/ })).not.toBeInTheDocument();
});

it('names EDIT and DELETE after the person, or after the email when the profile has no name', async () => {
  await renderPage();

  expect(screen.getByRole('button', { name: 'EDIT Ana Petrova' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'DELETE new@example.test' })).toBeInTheDocument();
});

it('filters by no team, incomplete profile, role, grade, skill and T-shirt size, together with the search', async () => {
  const user = userEvent.setup();
  await renderPage();

  await user.click(screen.getByRole('button', { name: 'NO TEAM' }));
  expect(names()).toEqual(['Unnamed hacker', 'Boris Admin', 'Master']);
  await user.click(screen.getByRole('button', { name: 'INCOMPLETE PROFILE' }));
  expect(names()).toEqual(['Unnamed hacker']);
  await user.click(screen.getByRole('button', { name: 'CLEAR FILTERS' }));
  expect(names()).toHaveLength(4);

  await user.selectOptions(screen.getByRole('combobox', { name: 'Role' }), 'admin');
  expect(names()).toEqual(['Boris Admin']);
  await user.selectOptions(screen.getByRole('combobox', { name: 'Role' }), '');
  await user.selectOptions(screen.getByRole('combobox', { name: 'Grade or year' }), 'uni2');
  expect(names()).toEqual(['Boris Admin']);
  await user.selectOptions(screen.getByRole('combobox', { name: 'Grade or year' }), '');
  await user.selectOptions(screen.getByRole('combobox', { name: 'Skill' }), 'design');
  expect(names()).toEqual(['Ana Petrova', 'Master']);
  await user.selectOptions(screen.getByRole('combobox', { name: 'T-shirt size' }), 'XL');
  expect(screen.getByText('Nobody matches the search and filters')).toBeInTheDocument();
  await user.selectOptions(screen.getByRole('combobox', { name: 'T-shirt size' }), 'M');

  await user.type(screen.getByRole('searchbox', { name: 'Search' }), 'master@');
  expect(names()).toEqual(['Master']);
});

it('checks the profile rules before saving and sends only what changed', async () => {
  const user = userEvent.setup();
  await renderPage();
  const dialog = await openEdit(user, 'Ana Petrova');
  const name = within(dialog).getByRole('textbox', { name: /^Name/ });

  await user.clear(name);
  await user.type(name, 'A');
  await user.click(within(dialog).getByRole('button', { name: 'SAVE' }));
  expect(updateUser).not.toHaveBeenCalled();
  expect(name).toHaveAccessibleDescription(expect.stringContaining('Too short.'));

  await user.type(name, 'na P.');
  await user.click(within(dialog).getByRole('radio', { name: 'L' }));
  await user.click(within(dialog).getByRole('button', { name: 'SAVE' }));
  expect(updateUser).toHaveBeenCalledWith('u1', { name: 'Ana P.', tshirtSize: 'L' });
  expect(await screen.findByText('Saved.')).toBeInTheDocument();
  expect(listUsers).toHaveBeenCalledTimes(2);
});

it('shows the server’s field errors next to their inputs', async () => {
  vi.mocked(updateUser).mockRejectedValue({ code: 'validation_failed', fields: { 'skills.0': 'invalid', phone: 'invalid' } });
  const user = userEvent.setup();
  await renderPage();
  const dialog = await openEdit(user, 'Ana Petrova');

  await user.click(within(dialog).getByRole('checkbox', { name: 'Backend' }));
  await user.click(within(dialog).getByRole('button', { name: 'SAVE' }));

  expect(await within(dialog).findByText('Some of the details are not valid', { exact: false })).toBeInTheDocument();
  expect(within(dialog).getByRole('textbox', { name: /^Phone/ })).toHaveAccessibleDescription(expect.stringContaining('This isn’t filled in correctly. Check it.'));
  expect(within(dialog).getByRole('group', { name: /^Skills/ })).toHaveAccessibleDescription(expect.stringContaining('This isn’t filled in correctly. Check it.'));
});

it('explains what an email change does before saving, and shows email_taken at the email', async () => {
  vi.mocked(updateUser).mockRejectedValue({ code: 'email_taken' });
  const user = userEvent.setup();
  await renderPage();
  const dialog = await openEdit(user, 'Ana Petrova');
  const email = within(dialog).getByRole('textbox', { name: /^Email/ });

  expect(within(dialog).queryByText('Saving a new email signs them out')).not.toBeInTheDocument();
  await user.clear(email);
  await user.type(email, 'Boris@Example.test');
  expect(within(dialog).getByText('Saving a new email signs them out')).toBeInTheDocument();
  expect(within(dialog).getByText(/every session and sign-in link of both addresses stops working/)).toBeInTheDocument();

  await user.click(within(dialog).getByRole('button', { name: 'SAVE' }));
  expect(updateUser).toHaveBeenCalledWith('u1', { email: 'boris@example.test' });
  // In the form's summary and at the field
  expect(await within(dialog).findAllByText('Another account already uses this email.')).toHaveLength(2);
  expect(email).toHaveAccessibleDescription(expect.stringContaining('Another account already uses this email.'));
});

it('changes the email of someone whose profile is still empty', async () => {
  const user = userEvent.setup();
  await renderPage();
  const dialog = await openEdit(user, 'Unnamed hacker');

  await user.clear(within(dialog).getByRole('textbox', { name: /^Email/ }));
  await user.type(within(dialog).getByRole('textbox', { name: /^Email/ }), 'fixed@example.test');
  await user.click(within(dialog).getByRole('button', { name: 'SAVE' }));

  expect(updateUser).toHaveBeenCalledWith('u2', { email: 'fixed@example.test' });
});

it('shows what each person has agreed to', async () => {
  const user = userEvent.setup();
  await renderPage();
  const dialog = await openEdit(user, 'Ana Petrova');
  expect(within(dialog).getByText(/on 10 January 2027 \(rules version: 15 December 2026\)/)).toBeInTheDocument();
  expect(within(dialog).getByText(/store the allergies: given on 11 January 2027/)).toBeInTheDocument();
  await user.click(within(dialog).getByRole('button', { name: 'CANCEL' }));

  const newcomer = await openEdit(user, 'Unnamed hacker');
  expect(within(newcomer).getByText('Hasn’t accepted the event rules yet.')).toBeInTheDocument();
  expect(within(newcomer).queryByText(/store the allergies/)).not.toBeInTheDocument();
});

it('removes a drawing (moderation) and can take that back before saving', async () => {
  const user = userEvent.setup();
  await renderPage();
  const dialog = await openEdit(user, 'Ana Petrova');

  await user.click(within(dialog).getByRole('button', { name: 'REMOVE DRAWING' }));
  expect(within(dialog).getByText('The drawing will be removed when you save.')).toBeInTheDocument();
  await user.click(within(dialog).getByRole('button', { name: 'KEEP IT' }));
  await user.click(within(dialog).getByRole('button', { name: 'REMOVE DRAWING' }));
  await user.click(within(dialog).getByRole('button', { name: 'SAVE' }));

  expect(updateUser).toHaveBeenCalledWith('u1', { avatar: null });
});

it('keeps the master admin’s email read-only and explains a refused delete', async () => {
  vi.mocked(deleteUser).mockRejectedValue({ code: 'forbidden' });
  const user = userEvent.setup();
  await renderPage();
  const dialog = await openEdit(user, 'Master');

  const email = within(dialog).getByRole('textbox', { name: /^Email/ });
  expect(email).toHaveAttribute('readonly');
  expect(email).toHaveAccessibleDescription(expect.stringContaining('set on the server'));
  await user.click(within(dialog).getByRole('button', { name: 'CANCEL' }));

  await user.click(within(rowOf('Master')).getByRole('button', { name: /^DELETE/ }));
  const confirm = screen.getByRole('alertdialog', { name: 'Delete this account?' });
  expect(confirm).toHaveTextContent('is the master admin. That account is protected');
  await user.click(within(confirm).getByRole('button', { name: 'DELETE' }));
  expect(await screen.findByText(/master admin’s account is protected/)).toBeInTheDocument();
});

it('lets only the master admin change an admin’s email', async () => {
  const user = userEvent.setup();
  await renderPage('admin');
  const dialog = await openEdit(user, 'Boris Admin');

  const email = within(dialog).getByRole('textbox', { name: /^Email/ });
  expect(email).toHaveAttribute('readonly');
  expect(email).toHaveAccessibleDescription(expect.stringContaining('Only the master admin can change an admin’s email.'));
});

it('explains why a leader with other members can’t be deleted yet', async () => {
  vi.mocked(deleteUser).mockRejectedValue({ code: 'leader_must_transfer' });
  const user = userEvent.setup();
  await renderPage();

  await user.click(within(rowOf('Ana Petrova')).getByRole('button', { name: /^DELETE/ }));
  const confirm = screen.getByRole('alertdialog', { name: 'Delete this account?' });
  expect(confirm).toHaveTextContent('Ana Petrova (ana@example.test) loses the account');
  await user.click(within(confirm).getByRole('button', { name: 'DELETE' }));

  expect(deleteUser).toHaveBeenCalledWith('u1');
  expect(await screen.findByText('Ana Petrova leads “Rakia”, which has other members. Make another member the leader first, then delete the account.')).toBeInTheDocument();
});

it('deletes an account after confirming', async () => {
  const user = userEvent.setup();
  await renderPage();

  await user.click(within(rowOf('Boris Admin')).getByRole('button', { name: /^DELETE/ }));
  await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'DELETE' }));

  expect(deleteUser).toHaveBeenCalledWith('u3');
  expect(await screen.findByText('Deleted.')).toBeInTheDocument();
});
