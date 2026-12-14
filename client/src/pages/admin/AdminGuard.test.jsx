import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeAll, expect, it, vi } from 'vitest';
import { getMe } from '../../api/hackathonApi.js';
import { SessionProvider } from '../../hooks/useSession.jsx';
import i18n from '../../i18n/i18n.js';
import AdminGuard from './AdminGuard.jsx';

vi.mock('../../api/hackathonApi.js', () => ({ getMe: vi.fn(), signOut: vi.fn() }));

const SIGNED_OUT = { user: null, team: null, joinRequests: [], invitations: [] };
const signedInAs = (role) => ({ ...SIGNED_OUT, user: { id: 'u1', name: 'Ana', email: 'ana@example.com', role } });

function renderGuard() {
  render(
    <SessionProvider>
      <MemoryRouter initialEntries={['/admin']}>
        <AdminGuard><p>admin area</p></AdminGuard>
      </MemoryRouter>
    </SessionProvider>,
  );
}

beforeAll(() => i18n.changeLanguage('en'));

it('asks a signed-out visitor to sign in', async () => {
  vi.mocked(getMe).mockResolvedValue(SIGNED_OUT);
  renderGuard();

  expect(await screen.findByRole('heading', { name: 'Sign in first' })).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'SIGN IN' })).toHaveAttribute('href', '/#register');
  expect(screen.queryByText('admin area')).not.toBeInTheDocument();
});

it('tells a participant they are not allowed', async () => {
  vi.mocked(getMe).mockResolvedValue(signedInAs('participant'));
  renderGuard();

  expect(await screen.findByRole('heading', { name: 'Not allowed' })).toBeInTheDocument();
  expect(screen.queryByText('admin area')).not.toBeInTheDocument();
});

it.each(['admin', 'master_admin'])('lets the %s role in', async (role) => {
  vi.mocked(getMe).mockResolvedValue(signedInAs(role));
  renderGuard();

  expect(await screen.findByText('admin area')).toBeInTheDocument();
});

it('shows nothing of the area while the session is still loading', () => {
  vi.mocked(getMe).mockReturnValue(new Promise(() => {}));
  renderGuard();

  expect(screen.getByRole('status')).toHaveTextContent('Checking your access…');
  expect(screen.queryByText('admin area')).not.toBeInTheDocument();
});
