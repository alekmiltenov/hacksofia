import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { request } from '../../api/client.js';
import i18n from '../../i18n/i18n.js';
import { ToastProvider } from '../../ui/Toast.jsx';
import AdminJudgesPage from './AdminJudgesPage.jsx';

vi.mock('../../api/client.js', async (importOriginal) => ({ ...(await importOriginal()), request: vi.fn() }));

const JUDGE = { id: 'j1', name: 'Ana', company: 'Acme', bioBg: 'Жури', bioEn: null, photoUrl: null, isVisible: false };

beforeAll(() => i18n.changeLanguage('en'));

beforeEach(() => {
  vi.mocked(request).mockReset().mockImplementation(async (path, options) => (options ? null : { judges: [JUDGE] }));
});

it('edits a judge from their current details, clearing a field with null', async () => {
  const user = userEvent.setup();
  render(<ToastProvider><AdminJudgesPage /></ToastProvider>);
  const row = (await screen.findAllByText('Ana'))[0].closest('tr');
  expect(row).toHaveTextContent('HIDDEN');

  await user.click(within(row).getByRole('button', { name: 'EDIT' }));
  const dialog = screen.getByRole('dialog', { name: 'Edit judge' });
  expect(within(dialog).getByRole('textbox', { name: /Bio in Bulgarian/ })).toHaveValue('Жури');
  await user.clear(within(dialog).getByRole('textbox', { name: /Company/ }));
  await user.click(within(dialog).getByRole('checkbox', { name: 'Visible on the site' }));
  await user.click(within(dialog).getByRole('button', { name: 'SAVE' }));

  expect(request).toHaveBeenCalledWith('/admin/judges/j1', {
    method: 'PATCH',
    body: { name: 'Ana', company: null, bioBg: 'Жури', bioEn: null, photoUrl: null, isVisible: true },
  });
  expect(await screen.findByText('Saved.')).toBeInTheDocument();
});
