import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeAll, beforeEach, expect, it, onTestFinished, vi } from 'vitest';
import { createTrack, deleteTrack, listTracks, updateTrack } from '../../api/adminApi.js';
import i18n from '../../i18n/i18n.js';
import { ToastProvider } from '../../ui/Toast.jsx';
import AdminTracksPage from './AdminTracksPage.jsx';

// Tracks are the first user of AdminResource, so these tests cover the pattern: list, search, sort, add, edit, delete.

vi.mock('../../api/adminApi.js', () => ({
  listTracks: vi.fn(),
  createTrack: vi.fn(),
  updateTrack: vi.fn(),
  deleteTrack: vi.fn(),
}));

const TRACKS = [
  { id: 't1', nameBg: 'Здраве', nameEn: 'Health' },
  { id: 't2', nameBg: 'Образование', nameEn: null },
];

function renderPage() {
  render(<ToastProvider><AdminTracksPage /></ToastProvider>);
}

const names = () => screen.getAllByRole('row').slice(1).map((row) => within(row).getAllByRole('cell')[0].textContent);
const rowOf = (name) => screen.getByRole('cell', { name }).closest('tr');

beforeAll(() => i18n.changeLanguage('en'));

beforeEach(() => {
  vi.mocked(listTracks).mockReset().mockResolvedValue(TRACKS);
  vi.mocked(createTrack).mockReset().mockResolvedValue({});
  vi.mocked(updateTrack).mockReset().mockResolvedValue({});
  vi.mocked(deleteTrack).mockReset().mockResolvedValue(undefined);
});

it('lists the tracks, with a dash for a missing English name', async () => {
  renderPage();

  expect(await screen.findByRole('cell', { name: 'Здраве' })).toBeInTheDocument();
  expect(within(rowOf('Образование')).getAllByRole('cell')[1]).toHaveTextContent('—');
});

it('searches both names and sorts by a column', async () => {
  const user = userEvent.setup();
  renderPage();
  await screen.findByRole('cell', { name: 'Здраве' });

  await user.click(screen.getByRole('button', { name: 'Name in Bulgarian' }));
  await user.click(screen.getByRole('button', { name: 'Name in Bulgarian' }));
  expect(names()).toEqual(['Образование', 'Здраве']);

  await user.type(screen.getByRole('searchbox', { name: 'Search' }), 'heal');
  expect(names()).toEqual(['Здраве']);

  await user.clear(screen.getByRole('searchbox', { name: 'Search' }));
  await user.type(screen.getByRole('searchbox', { name: 'Search' }), 'nothing like it');
  expect(screen.getByText('Nothing matches the search')).toBeInTheDocument();
});

it('says so when there are no tracks yet', async () => {
  vi.mocked(listTracks).mockResolvedValue([]);
  renderPage();

  expect(await screen.findByText('No tracks yet')).toBeInTheDocument();
});

it('adds a track, sending an empty English name as null, and reloads the list', async () => {
  const user = userEvent.setup();
  renderPage();
  await screen.findByRole('cell', { name: 'Здраве' });

  await user.click(screen.getByRole('button', { name: 'NEW TRACK' }));
  const dialog = screen.getByRole('dialog', { name: 'New track' });
  await user.type(within(dialog).getByRole('textbox', { name: /Name in Bulgarian/ }), 'Climate');
  await user.click(within(dialog).getByRole('button', { name: 'SAVE' }));

  expect(createTrack).toHaveBeenCalledWith({ nameBg: 'Climate', nameEn: null });
  expect(await screen.findByText('Saved.')).toBeInTheDocument();
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(listTracks).toHaveBeenCalledTimes(2);
});

it.each([
  ['bg', 'НОВО НАПРАВЛЕНИЕ', /Име на български/, 'ЗАПАЗИ', 'Твърде кратко.'],
  ['en', 'NEW TRACK', /Name in Bulgarian/, 'SAVE', 'Too short.'],
])('sends an empty required name and shows the error in the site’s language (%s), not the browser’s', async (language, add, label, save, message) => {
  await i18n.changeLanguage(language);
  onTestFinished(() => i18n.changeLanguage('en'));
  vi.mocked(createTrack).mockRejectedValue({ code: 'validation_failed', fields: { nameBg: 'too_short' } });
  const user = userEvent.setup();
  renderPage();
  await screen.findByRole('cell', { name: 'Здраве' });

  await user.click(screen.getByRole('button', { name: add }));
  const dialog = screen.getByRole('dialog');
  const name = within(dialog).getByRole('textbox', { name: label });
  expect(name).toBeRequired();
  expect(name.closest('form')).toHaveAttribute('novalidate');
  await user.click(within(dialog).getByRole('button', { name: save }));

  expect(createTrack).toHaveBeenCalledWith({ nameBg: '', nameEn: null });
  expect(await within(dialog).findByText(message)).toBeInTheDocument();
  expect(name).toHaveAccessibleDescription(message);
  await waitFor(() => expect(name).toHaveFocus());
});

it('locks the form while it saves and unlocks it after an error', async () => {
  let reject;
  vi.mocked(updateTrack).mockReturnValueOnce(new Promise((_, fail) => { reject = fail; }));
  const user = userEvent.setup();
  renderPage();
  await screen.findByRole('cell', { name: 'Здраве' });

  await user.click(within(rowOf('Здраве')).getByRole('button', { name: 'EDIT' }));
  const dialog = screen.getByRole('dialog', { name: 'Edit track' });
  const nameEn = within(dialog).getByRole('textbox', { name: /Name in English/ });
  await user.click(within(dialog).getByRole('button', { name: 'SAVE' }));
  expect(nameEn).toBeDisabled();

  reject({ code: 'internal_error' });
  expect(await within(dialog).findByRole('alert')).toBeInTheDocument();
  expect(nameEn).toBeEnabled();
});

it('shows the server’s field errors in the form and keeps it open', async () => {
  vi.mocked(createTrack).mockRejectedValue({ code: 'validation_failed', fields: { nameBg: 'too_short' } });
  const user = userEvent.setup();
  renderPage();
  await screen.findByRole('cell', { name: 'Здраве' });

  await user.click(screen.getByRole('button', { name: 'NEW TRACK' }));
  const dialog = screen.getByRole('dialog', { name: 'New track' });
  await user.type(within(dialog).getByRole('textbox', { name: /Name in Bulgarian/ }), '   ');
  await user.click(within(dialog).getByRole('button', { name: 'SAVE' }));

  expect(await within(dialog).findByRole('alert')).toHaveTextContent('Some of the details are not valid');
  expect(within(dialog).getByRole('textbox', { name: /Name in Bulgarian/ })).toHaveAccessibleDescription('Too short.');
});

it('edits a track starting from its current names', async () => {
  const user = userEvent.setup();
  renderPage();
  await screen.findByRole('cell', { name: 'Здраве' });

  await user.click(within(rowOf('Здраве')).getByRole('button', { name: 'EDIT' }));
  const dialog = screen.getByRole('dialog', { name: 'Edit track' });
  const nameEn = within(dialog).getByRole('textbox', { name: /Name in English/ });
  expect(nameEn).toHaveValue('Health');
  await user.clear(nameEn);
  await user.type(nameEn, 'Healthcare');
  await user.click(within(dialog).getByRole('button', { name: 'SAVE' }));

  expect(updateTrack).toHaveBeenCalledWith('t1', { nameBg: 'Здраве', nameEn: 'Healthcare' });
});

it('deletes a track only after confirming', async () => {
  const user = userEvent.setup();
  renderPage();
  await screen.findByRole('cell', { name: 'Здраве' });

  await user.click(within(rowOf('Здраве')).getByRole('button', { name: 'DELETE' }));
  const confirm = screen.getByRole('alertdialog', { name: 'Delete this track?' });
  expect(confirm).toHaveTextContent('“Здраве” disappears from the site');

  await user.click(within(confirm).getByRole('button', { name: 'CANCEL' }));
  expect(deleteTrack).not.toHaveBeenCalled();

  await user.click(within(rowOf('Здраве')).getByRole('button', { name: 'DELETE' }));
  await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'DELETE' }));
  expect(deleteTrack).toHaveBeenCalledWith('t1');
  expect(await screen.findByText('Deleted.')).toBeInTheDocument();
});

it('keeps the delete confirmation open on an error, but closes it and reloads when the track is already gone', async () => {
  vi.mocked(deleteTrack).mockRejectedValueOnce({ code: 'internal_error' }).mockRejectedValueOnce({ code: 'not_found' });
  const user = userEvent.setup();
  renderPage();
  await screen.findByRole('cell', { name: 'Здраве' });
  vi.mocked(listTracks).mockResolvedValue([TRACKS[1]]);

  await user.click(within(rowOf('Здраве')).getByRole('button', { name: 'DELETE' }));
  const confirm = screen.getByRole('alertdialog');
  await user.click(within(confirm).getByRole('button', { name: 'DELETE' }));
  expect(await screen.findByText(/Something went wrong/)).toBeInTheDocument();
  expect(confirm).toBeInTheDocument();
  expect(listTracks).toHaveBeenCalledTimes(1);

  await user.click(within(confirm).getByRole('button', { name: 'DELETE' }));
  expect(await screen.findByText(/couldn’t find/)).toBeInTheDocument();
  expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  expect(names()).toEqual(['Образование']);
});

it('keeps the form open on an error, but closes it and reloads when the track is already gone', async () => {
  vi.mocked(updateTrack).mockRejectedValueOnce({ code: 'internal_error' }).mockRejectedValueOnce({ code: 'not_found' });
  const user = userEvent.setup();
  renderPage();
  await screen.findByRole('cell', { name: 'Здраве' });
  vi.mocked(listTracks).mockResolvedValue([TRACKS[1]]);

  await user.click(within(rowOf('Здраве')).getByRole('button', { name: 'EDIT' }));
  const dialog = screen.getByRole('dialog', { name: 'Edit track' });
  await user.click(within(dialog).getByRole('button', { name: 'SAVE' }));
  expect(await within(dialog).findByRole('alert')).toHaveTextContent('Something went wrong');
  expect(listTracks).toHaveBeenCalledTimes(1);

  await user.click(within(dialog).getByRole('button', { name: 'SAVE' }));
  expect(await screen.findByText(/couldn’t find/)).toBeInTheDocument();
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(names()).toEqual(['Образование']);
});

it('explains a failed load and tries again', async () => {
  vi.mocked(listTracks).mockRejectedValueOnce({ code: 'forbidden' });
  const user = userEvent.setup();
  renderPage();

  expect(await screen.findByRole('alert')).toHaveTextContent('You don’t have permission');
  await user.click(screen.getByRole('button', { name: 'TRY AGAIN' }));
  expect(await screen.findByRole('cell', { name: 'Здраве' })).toBeInTheDocument();
});
