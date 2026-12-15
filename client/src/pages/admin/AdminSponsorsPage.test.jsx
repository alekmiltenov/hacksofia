import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { ApiError, request } from '../../api/client.js';
import i18n from '../../i18n/i18n.js';
import { ToastProvider } from '../../ui/Toast.jsx';
import AdminSponsorsPage from './AdminSponsorsPage.jsx';

vi.mock('../../api/client.js', async (importOriginal) => ({ ...(await importOriginal()), request: vi.fn() }));

const SPONSORS = [
  { id: 's1', name: 'Zeta', tier: 'alpha', logoUrl: 'https://example.com/z.png', websiteUrl: 'https://example.com', isVisible: true },
  { id: 's2', name: 'Beta Co', tier: 'partner', logoUrl: null, websiteUrl: null, isVisible: false },
];

const names = () => screen.getAllByRole('row').slice(1).map((row) => within(row).getAllByRole('cell')[0].textContent);

async function renderPage() {
  render(<ToastProvider><AdminSponsorsPage /></ToastProvider>);
  await screen.findAllByText('Zeta');
}

beforeAll(() => i18n.changeLanguage('en'));

beforeEach(() => {
  vi.mocked(request).mockReset().mockImplementation(async (path, options) => (options ? null : { sponsors: SPONSORS }));
});

it('lists the tiers in their order and marks the hidden sponsor', async () => {
  const user = userEvent.setup();
  await renderPage();

  expect(screen.getAllByText('Beta Co')[0].closest('tr')).toHaveTextContent('HIDDEN');
  expect(screen.getByRole('link', { name: 'https://example.com' })).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Tier' }));
  expect(names()).toEqual(['Zeta', 'Beta CoHIDDEN']);
});

it('adds a sponsor with the chosen tier', async () => {
  const user = userEvent.setup();
  await renderPage();

  await user.click(screen.getByRole('button', { name: 'NEW SPONSOR' }));
  const dialog = screen.getByRole('dialog', { name: 'New sponsor' });
  await user.type(within(dialog).getByRole('textbox', { name: /^Name/ }), 'Gamma Ltd');
  await user.selectOptions(within(dialog).getByRole('combobox', { name: /Tier/ }), 'GAMMA');
  await user.type(within(dialog).getByRole('textbox', { name: /Website URL/ }), ' https://gamma.example ');
  await user.click(within(dialog).getByRole('button', { name: 'SAVE' }));

  expect(request).toHaveBeenCalledWith('/admin/sponsors', {
    method: 'POST',
    body: { name: 'Gamma Ltd', tier: 'gamma', logoUrl: null, websiteUrl: 'https://gamma.example', isVisible: true },
  });
});

it('explains a delete that fails', async () => {
  vi.mocked(request).mockImplementation(async (path, options) => {
    if (options) throw new ApiError(404, 'not_found', 'Sponsor not found.');
    return { sponsors: SPONSORS };
  });
  const user = userEvent.setup();
  await renderPage();

  await user.click(within(screen.getAllByText('Zeta')[0].closest('tr')).getByRole('button', { name: 'DELETE' }));
  await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'DELETE' }));

  expect(await screen.findByText('This no longer exists. Reload the page to see what changed.')).toBeInTheDocument();
});
