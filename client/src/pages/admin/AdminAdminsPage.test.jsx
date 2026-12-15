import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { grantAdmin, listUsers, revokeAdmin } from '../../api/adminApi.js';
import i18n from '../../i18n/i18n.js';
import { ToastProvider } from '../../ui/Toast.jsx';
import AdminAdminsPage from './AdminAdminsPage.jsx';

vi.mock('../../api/adminApi.js', () => ({ grantAdmin: vi.fn(), listUsers: vi.fn(), revokeAdmin: vi.fn() }));

const USERS = [
  { id: 'm1', name: 'Alek', email: 'master@example.test', role: 'master_admin' },
  { id: 'a1', name: 'Bilyana', email: 'bilyana@example.test', role: 'admin' },
  { id: 'u1', name: 'Vesela', email: 'vesela@example.test', role: 'participant' },
  { id: 'u2', name: null, email: 'new@example.test', role: 'participant' },
];

const rowOf = (name) => screen.getByRole('cell', { name }).closest('tr');

const askToGrant = (user, name) => user.click(within(rowOf(name)).getByRole('button', { name: 'MAKE ADMIN' }));
const confirmGrant = (user) => user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'MAKE ADMIN' }));

async function renderPage() {
  render(<ToastProvider><AdminAdminsPage /></ToastProvider>);
  await screen.findByRole('cell', { name: 'Bilyana' });
}

beforeAll(() => i18n.changeLanguage('en'));

beforeEach(() => {
  vi.mocked(listUsers).mockReset().mockResolvedValue(USERS);
  vi.mocked(grantAdmin).mockReset().mockResolvedValue(undefined);
  vi.mocked(revokeAdmin).mockReset().mockResolvedValue(undefined);
});

it('lists the admins, with the master admin protected', async () => {
  await renderPage();

  expect(listUsers).toHaveBeenCalledTimes(1);
  expect(screen.getByText(/They don’t count as participants: to edit or delete an admin’s account, revoke the access first/)).toBeInTheDocument();
  expect(screen.queryByRole('cell', { name: 'Vesela' })).not.toBeInTheDocument(); // a participant isn't an admin
  expect(within(rowOf('Alek')).getByText('MASTER · PROTECTED')).toBeInTheDocument();
  expect(within(rowOf('Alek')).queryByRole('button')).not.toBeInTheDocument();
  expect(within(rowOf('Bilyana')).getByRole('button', { name: 'REVOKE' })).toBeInTheDocument();
});

it('finds participants by name or email and makes one an admin', async () => {
  const user = userEvent.setup();
  await renderPage();
  expect(screen.queryByRole('table', { name: 'People found' })).not.toBeInTheDocument();
  const search = screen.getByRole('searchbox', { name: 'Find a person' });

  // Admins aren't offered again
  await user.type(search, 'bilyana');
  expect(screen.getByText('Nobody matches the search')).toBeInTheDocument();

  await user.clear(search);
  await user.type(search, 'NEW@');
  expect(within(rowOf('new@example.test')).getAllByRole('cell')[0]).toHaveTextContent('Unnamed hacker');

  await user.clear(search);
  await user.type(search, 'vese');
  await askToGrant(user, 'Vesela');
  const confirm = screen.getByRole('alertdialog', { name: 'Make this person an admin?' });
  expect(confirm).toHaveTextContent('Vesela (vesela@example.test) will see everyone’s private details');
  await user.click(within(confirm).getByRole('button', { name: 'CANCEL' }));
  expect(grantAdmin).not.toHaveBeenCalled();

  await askToGrant(user, 'Vesela');
  await confirmGrant(user);

  expect(grantAdmin).toHaveBeenCalledWith('u1');
  expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  expect(await screen.findByText('Vesela is now an admin.')).toBeInTheDocument();
  expect(listUsers).toHaveBeenCalledTimes(2);
});

it('doesn’t match the search “null” against people without a name', async () => {
  const user = userEvent.setup();
  await renderPage();

  await user.type(screen.getByRole('searchbox', { name: 'Find a person' }), 'null');
  expect(screen.getByText('Nobody matches the search')).toBeInTheDocument();
});

it('keeps the question open and busy while the grant runs', async () => {
  let finish;
  vi.mocked(grantAdmin).mockReturnValue(new Promise((resolve) => (finish = resolve)));
  const user = userEvent.setup();
  await renderPage();
  await user.type(screen.getByRole('searchbox', { name: 'Find a person' }), 'vese');

  await askToGrant(user, 'Vesela');
  await confirmGrant(user);
  expect(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'MAKE ADMIN' })).toHaveAttribute('aria-busy', 'true');

  await act(async () => finish());
  expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
});

it('revokes only after confirming', async () => {
  const user = userEvent.setup();
  await renderPage();

  await user.click(within(rowOf('Bilyana')).getByRole('button', { name: 'REVOKE' }));
  const confirm = screen.getByRole('alertdialog', { name: 'Revoke admin access?' });
  expect(confirm).toHaveTextContent('Bilyana goes back to being a participant');
  await user.click(within(confirm).getByRole('button', { name: 'CANCEL' }));
  expect(revokeAdmin).not.toHaveBeenCalled();

  await user.click(within(rowOf('Bilyana')).getByRole('button', { name: 'REVOKE' }));
  await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'REVOKE' }));
  expect(revokeAdmin).toHaveBeenCalledWith('a1');
  expect(await screen.findByText('Bilyana is no longer an admin.')).toBeInTheDocument();
  expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  expect(listUsers).toHaveBeenCalledTimes(2);
});

it('moves focus to the next admin after a revoke, and to the table when none is left', async () => {
  const user = userEvent.setup();
  const [alek, bilyana] = [USERS[0], USERS[1]];
  const cyril = { id: 'a2', name: 'Cyril', email: 'cyril@example.test', role: 'admin' };
  vi.mocked(listUsers).mockResolvedValue([alek, bilyana, cyril]);
  await renderPage();
  const revoke = async (name, listAfter) => {
    await user.click(within(rowOf(name)).getByRole('button', { name: 'REVOKE' }));
    vi.mocked(listUsers).mockResolvedValue(listAfter);
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'REVOKE' }));
  };

  await revoke('Bilyana', [alek, cyril]);
  await waitFor(() => expect(within(rowOf('Cyril')).getByRole('button', { name: 'REVOKE' })).toHaveFocus());

  await revoke('Cyril', [alek]);
  await waitFor(() => expect(screen.getByRole('table', { name: 'Admins' }).parentElement).toHaveFocus());
});

it('moves focus to the next person after making an admin, and to the table when none is left', async () => {
  const user = userEvent.setup();
  const [alek, bilyana, vesela] = USERS;
  const velin = { id: 'u3', name: 'Velin', email: 'velin@example.test', role: 'participant' };
  vi.mocked(listUsers).mockResolvedValue([alek, bilyana, vesela, velin]);
  await renderPage();
  await user.type(screen.getByRole('searchbox', { name: 'Find a person' }), 've');

  vi.mocked(listUsers).mockResolvedValue([alek, bilyana, { ...vesela, role: 'admin' }, velin]);
  await askToGrant(user, 'Vesela');
  await confirmGrant(user);
  await waitFor(() => expect(within(rowOf('Velin')).getByRole('button', { name: 'MAKE ADMIN' })).toHaveFocus());

  vi.mocked(listUsers).mockResolvedValue([alek, bilyana, { ...vesela, role: 'admin' }, { ...velin, role: 'admin' }]);
  await askToGrant(user, 'Velin');
  await confirmGrant(user);
  await waitFor(() => expect(screen.getByRole('table', { name: 'People found' }).parentElement).toHaveFocus());
});

it('shows the server’s refusal', async () => {
  vi.mocked(revokeAdmin).mockRejectedValue({ code: 'forbidden' });
  const user = userEvent.setup();
  await renderPage();

  await user.click(within(rowOf('Bilyana')).getByRole('button', { name: 'REVOKE' }));
  await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'REVOKE' }));

  expect(await screen.findByText('You don’t have permission to do this. Reload the page. If you think this is a mistake, write to the organizers.')).toBeInTheDocument();
  expect(screen.getByRole('alertdialog')).toBeInTheDocument();
  expect(listUsers).toHaveBeenCalledTimes(1);
});

it('closes the question and reloads when the account to revoke was deleted meanwhile', async () => {
  vi.mocked(revokeAdmin).mockRejectedValue({ code: 'not_found' });
  const user = userEvent.setup();
  await renderPage();
  vi.mocked(listUsers).mockResolvedValue(USERS.filter((person) => person.id !== 'a1'));

  await user.click(within(rowOf('Bilyana')).getByRole('button', { name: 'REVOKE' }));
  await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'REVOKE' }));

  expect(await screen.findByText(/This no longer exists/)).toBeInTheDocument();
  expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  await waitFor(() => expect(screen.queryByRole('cell', { name: 'Bilyana' })).not.toBeInTheDocument());
});

it('reloads when the account to make an admin was deleted meanwhile, but not on other errors', async () => {
  vi.mocked(grantAdmin).mockRejectedValueOnce({ code: 'internal_error' }).mockRejectedValueOnce({ code: 'not_found' });
  const user = userEvent.setup();
  await renderPage();
  await user.type(screen.getByRole('searchbox', { name: 'Find a person' }), 'vese');

  await askToGrant(user, 'Vesela');
  await confirmGrant(user);
  expect(await screen.findByText(/Something went wrong/)).toBeInTheDocument();
  expect(screen.getByRole('alertdialog')).toBeInTheDocument();
  expect(listUsers).toHaveBeenCalledTimes(1);

  vi.mocked(listUsers).mockResolvedValue(USERS.filter((person) => person.id !== 'u1'));
  await confirmGrant(user);
  expect(await screen.findByText(/This no longer exists/)).toBeInTheDocument();
  expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  expect(await screen.findByText('Nobody matches the search')).toBeInTheDocument();
});

it('explains a failed load and tries again', async () => {
  vi.mocked(listUsers).mockRejectedValueOnce({ code: 'forbidden' });
  const user = userEvent.setup();
  render(<ToastProvider><AdminAdminsPage /></ToastProvider>);

  expect(await screen.findByRole('alert')).toHaveTextContent('You don’t have permission to do this. Reload the page. If you think this is a mistake, write to the organizers.');
  await user.click(screen.getByRole('button', { name: 'TRY AGAIN' }));
  expect(await screen.findByRole('cell', { name: 'Bilyana' })).toBeInTheDocument();
});
