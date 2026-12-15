import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { listLogEntries, listUsers } from '../../api/adminApi.js';
import { useSession } from '../../hooks/useSession.jsx';
import i18n from '../../i18n/i18n.js';
import { ToastProvider } from '../../ui/Toast.jsx';
import AdminArea from './AdminArea.jsx';

// The log and the list of admins are for the master admin only.

vi.mock('../../hooks/useSession.jsx', () => ({ useSession: vi.fn() }));
vi.mock('../../api/adminApi.js', async (importOriginal) => ({
  ...(await importOriginal()),
  listLogEntries: vi.fn(),
  listUsers: vi.fn(),
}));

function renderArea(role, path) {
  vi.mocked(useSession).mockReturnValue({ user: { id: 'u1', role } });
  render(
    <ToastProvider>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="admin/*" element={<AdminArea />} />
        </Routes>
      </MemoryRouter>
    </ToastProvider>,
  );
}

beforeAll(() => i18n.changeLanguage('en'));

beforeEach(() => {
  vi.mocked(listLogEntries).mockReset().mockResolvedValue([]);
  vi.mocked(listUsers).mockReset().mockResolvedValue([]);
});

const MASTER_SECTIONS = [['Log', '/admin/log'], ['Admins', '/admin/admins']];

it.each(MASTER_SECTIONS)('gives the master admin %s', async (name, path) => {
  renderArea('master_admin', path);

  expect(screen.getByRole('link', { name })).toHaveAttribute('href', path);
  expect(await screen.findByRole('heading', { level: 1, name })).toBeInTheDocument();
  expect(listUsers).toHaveBeenCalled();
});

it.each(MASTER_SECTIONS)('hides %s from a plain admin, in the menu and by address', (name, path) => {
  renderArea('admin', path);

  expect(screen.getByRole('link', { name: 'Results' })).toHaveAttribute('href', '/admin/results');
  expect(screen.queryByText(name)).not.toBeInTheDocument();
  expect(screen.getByRole('heading', { level: 1, name: '404' })).toBeInTheDocument();
  expect(listUsers).not.toHaveBeenCalled();
});
