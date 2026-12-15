import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { listAdmins, listUsers } from '../../api/adminApi.js';
import { useSession } from '../../hooks/useSession.jsx';
import i18n from '../../i18n/i18n.js';
import { ToastProvider } from '../../ui/Toast.jsx';
import AdminArea from './AdminArea.jsx';

// The Admins section is for the master admin only.

vi.mock('../../hooks/useSession.jsx', () => ({ useSession: vi.fn() }));
vi.mock('../../api/adminApi.js', async (importOriginal) => ({
  ...(await importOriginal()),
  listAdmins: vi.fn(),
  listUsers: vi.fn(),
}));

function renderArea(role) {
  vi.mocked(useSession).mockReturnValue({ user: { id: 'u1', role } });
  render(
    <ToastProvider>
      <MemoryRouter initialEntries={['/admin/admins']}>
        <Routes>
          <Route path="admin/*" element={<AdminArea />} />
        </Routes>
      </MemoryRouter>
    </ToastProvider>,
  );
}

beforeAll(() => i18n.changeLanguage('en'));

beforeEach(() => {
  vi.mocked(listAdmins).mockReset().mockResolvedValue([]);
  vi.mocked(listUsers).mockReset().mockResolvedValue([]);
});

it('gives the master admin the Admins section', async () => {
  renderArea('master_admin');

  expect(screen.getByRole('link', { name: 'Admins' })).toHaveAttribute('href', '/admin/admins');
  expect(await screen.findByRole('heading', { level: 1, name: 'Admins' })).toBeInTheDocument();
  expect(listAdmins).toHaveBeenCalled();
});

it('hides it from a plain admin, in the menu and by address', () => {
  renderArea('admin');

  expect(screen.getByRole('link', { name: 'Log' })).toHaveAttribute('href', '/admin/log');
  expect(screen.queryByText('Admins')).not.toBeInTheDocument();
  expect(screen.queryByRole('heading', { level: 1, name: 'Admins' })).not.toBeInTheDocument();
  expect(listAdmins).not.toHaveBeenCalled();
});
