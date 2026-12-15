import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { ApiError, request } from '../../api/client.js';
import i18n from '../../i18n/i18n.js';
import { ToastProvider } from '../../ui/Toast.jsx';
import AdminMentorsPage from './AdminMentorsPage.jsx';

vi.mock('../../api/client.js', async (importOriginal) => ({ ...(await importOriginal()), request: vi.fn() }));

const IVA = {
  id: 'm1',
  name: 'Iva',
  company: 'Acme',
  expertiseBg: 'Бекенд',
  expertiseEn: 'Backend',
  bioBg: null,
  bioEn: null,
  contact: null,
  photoUrl: 'https://example.com/iva.png',
  maxTeams: 3,
  isVisible: true,
  teamCount: 2,
};
const PETAR = { ...IVA, id: 'm2', name: 'Petar', company: null, expertiseEn: null, photoUrl: null, isVisible: false, teamCount: 0 };

const rowOf = (name) => screen.getByText(name).closest('tr');
const writes = () => vi.mocked(request).mock.calls.filter(([, options]) => options);

async function renderPage() {
  render(<ToastProvider><AdminMentorsPage /></ToastProvider>);
  await screen.findByText('Iva');
}

async function openEdit(user, name) {
  await user.click(within(rowOf(name)).getByRole('button', { name: /^EDIT/ }));
  return screen.getByRole('dialog', { name: 'Edit mentor' });
}

beforeAll(() => i18n.changeLanguage('en'));

beforeEach(() => {
  vi.mocked(request).mockReset().mockImplementation(async (path, options) => (options ? null : { mentors: [IVA, PETAR] }));
});

it('lists every mentor with the teams that picked them, and marks the hidden one', async () => {
  await renderPage();

  expect(request).toHaveBeenCalledWith('/admin/mentors');
  expect(rowOf('Iva')).toHaveTextContent('2 of 3');
  expect(rowOf('Iva')).toHaveTextContent('Backend');
  expect(rowOf('Iva').querySelector('img')).toHaveAttribute('src', IVA.photoUrl);
  expect(rowOf('Iva')).not.toHaveTextContent('HIDDEN');
  expect(rowOf('Petar')).toHaveTextContent('HIDDEN');
  expect(rowOf('Petar')).toHaveTextContent('Бекенд'); // no English text, so the Bulgarian one
});

it('adds a mentor, sending empty optional fields as null', async () => {
  const user = userEvent.setup();
  await renderPage();

  await user.click(screen.getByRole('button', { name: 'NEW MENTOR' }));
  const dialog = screen.getByRole('dialog', { name: 'New mentor' });
  const field = (label) => within(dialog).getByRole('textbox', { name: label });
  await user.type(field(/^Name/), 'Maria');
  await user.type(field(/Expertise in Bulgarian/), 'Дизайн');
  await user.type(field(/Bio in English/), 'Designs things');
  await user.clear(within(dialog).getByRole('textbox', { name: /Max teams/ }));
  await user.type(within(dialog).getByRole('textbox', { name: /Max teams/ }), '2');
  await user.click(within(dialog).getByRole('checkbox', { name: 'Visible on the site' }));
  await user.click(within(dialog).getByRole('button', { name: 'SAVE' }));

  expect(writes()).toEqual([
    [
      '/admin/mentors',
      {
        method: 'POST',
        body: {
          name: 'Maria',
          company: null,
          expertiseBg: 'Дизайн',
          expertiseEn: null,
          bioBg: null,
          bioEn: 'Designs things',
          contact: null,
          photoUrl: null,
          maxTeams: 2,
          isVisible: false,
        },
      },
    ],
  ]);
  expect(await screen.findByText('Saved.')).toBeInTheDocument();
});

it('explains mentor_full when max teams goes below the teams that picked them', async () => {
  vi.mocked(request).mockImplementation(async (path, options) => {
    if (options) throw new ApiError(409, 'mentor_full', 'This mentor has more assigned teams than the requested capacity.');
    return { mentors: [IVA] };
  });
  const user = userEvent.setup();
  await renderPage();

  const dialog = await openEdit(user, 'Iva');
  const maxTeams = within(dialog).getByRole('textbox', { name: /Max teams/ });
  expect(maxTeams).toHaveAccessibleDescription('2 teams have picked this mentor.');
  await user.clear(maxTeams);
  await user.type(maxTeams, '1');
  await user.click(within(dialog).getByRole('button', { name: 'SAVE' }));

  expect(writes()[0][0]).toBe('/admin/mentors/m1');
  expect(writes()[0][1]).toMatchObject({ method: 'PATCH', body: { maxTeams: 1 } });
  expect(await within(dialog).findByRole('alert')).toHaveTextContent('the maximum can’t be this low');
  expect(screen.getByRole('dialog')).toBeInTheDocument();
});

it('sends only the changed fields, and nothing for a space at the end', async () => {
  const user = userEvent.setup();
  await renderPage();

  let dialog = await openEdit(user, 'Iva');
  await user.type(within(dialog).getByRole('textbox', { name: /Name/ }), ' ');
  await user.click(within(dialog).getByRole('button', { name: 'SAVE' }));
  await screen.findByText('Saved.');
  expect(writes()).toEqual([]);

  dialog = await openEdit(user, 'Iva');
  await user.type(within(dialog).getByRole('textbox', { name: /Contact/ }), 'Discord: @iva');
  await user.click(within(dialog).getByRole('button', { name: 'SAVE' }));

  await waitFor(() => expect(writes()).toEqual([['/admin/mentors/m1', { method: 'PATCH', body: { contact: 'Discord: @iva' } }]]));
});

it('sends an empty max teams as null, not 0', async () => {
  const user = userEvent.setup();
  await renderPage();

  const dialog = await openEdit(user, 'Iva');
  await user.clear(within(dialog).getByRole('textbox', { name: /Max teams/ }));
  await user.click(within(dialog).getByRole('button', { name: 'SAVE' }));

  expect(writes()[0][1].body).toMatchObject({ maxTeams: null });
});

it('shows the server’s field errors next to their inputs, in Bulgarian too', async () => {
  vi.mocked(request).mockImplementation(async (path, options) => {
    if (options) throw new ApiError(400, 'validation_failed', '', { photoUrl: 'invalid', bioEn: 'too_short' });
    return { mentors: [IVA] };
  });
  const user = userEvent.setup();
  await renderPage();

  const dialog = await openEdit(user, 'Iva');
  await user.type(within(dialog).getByRole('textbox', { name: /Contact/ }), 'Discord');
  await user.click(within(dialog).getByRole('button', { name: 'SAVE' }));

  expect(await within(dialog).findByRole('alert')).toHaveTextContent('Some of the details are not valid');
  expect(within(dialog).getByRole('textbox', { name: /Photo URL/ })).toHaveAccessibleDescription(/This isn’t filled in correctly\./);
  expect(within(dialog).getByRole('textbox', { name: /Bio in English/ })).toHaveAccessibleDescription('Too short.');
});

it('previews the photo in the form, and says when there is nothing to show', async () => {
  const user = userEvent.setup();
  await renderPage();

  const dialog = await openEdit(user, 'Iva');
  const preview = () => within(dialog).getByRole('img', { name: 'Photo URL: preview' });
  expect(preview()).toHaveAttribute('src', IVA.photoUrl);
  fireEvent.error(preview());
  expect(within(dialog).getByText('No preview')).toBeInTheDocument();

  const url = within(dialog).getByRole('textbox', { name: /Photo URL/ });
  await user.clear(url);
  expect(within(dialog).queryByText('No preview')).not.toBeInTheDocument();
  await user.type(url, 'http://example.com/a.png');
  expect(within(dialog).getByText('No preview')).toBeInTheDocument();
  await user.clear(url);
  await user.type(url, 'HTTPS://example.com/a.png');
  expect(preview()).toHaveAttribute('src', 'HTTPS://example.com/a.png');
});

it('deletes after confirming, saying how many teams lose their mentor', async () => {
  const user = userEvent.setup();
  await renderPage();

  await user.click(within(rowOf('Iva')).getByRole('button', { name: /^DELETE/ }));
  const confirm = screen.getByRole('alertdialog', { name: 'Delete this mentor?' });
  expect(confirm).toHaveTextContent('2 teams that picked this mentor are left without one');
  await user.click(within(confirm).getByRole('button', { name: 'DELETE' }));

  expect(writes()).toEqual([['/admin/mentors/m1', { method: 'DELETE' }]]);
  expect(await screen.findByText('Deleted.')).toBeInTheDocument();
});
