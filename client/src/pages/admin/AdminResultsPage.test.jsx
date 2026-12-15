import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { getAdminSettings, listTeams, reorderResults, resultsApi, updateAdminSettings } from '../../api/adminApi.js';
import i18n from '../../i18n/i18n.js';
import { ToastProvider } from '../../ui/Toast.jsx';
import AdminResultsPage from './AdminResultsPage.jsx';

vi.mock('../../hooks/useEventContent.jsx', () => ({ useEventContent: () => ({ refreshSettings: vi.fn() }) }));
vi.mock('../../api/adminApi.js', () => ({
  resultsApi: { list: vi.fn(), save: vi.fn(), remove: vi.fn() },
  reorderResults: vi.fn(),
  listTeams: vi.fn(),
  getAdminSettings: vi.fn(),
  updateAdminSettings: vi.fn(),
}));

const TEAMS = [{ id: 'b', name: 'Bytes' }, { id: 'a', name: 'Arrays' }, { id: 'c', name: 'Cache' }];
const result = (id, teamId, order, fields) => ({ id, teamId, order, place: null, awardBg: null, awardEn: null, note: null, ...fields });
// Two share an order, as hand-entered results can
const RESULTS = [
  result('r1', 'a', 1, { place: 1, awardBg: 'Голямата награда', awardEn: 'Grand prize' }),
  result('r2', 'b', 5, { place: 2, note: '87 points' }),
  result('r3', 'c', 5, { awardBg: 'Дизайн' }),
];
// What the page passes back to the API calls: the result with its team's name
const RESULTS_WITH_NAMES = RESULTS.map((entry, i) => ({ ...entry, teamName: TEAMS[[1, 0, 2][i]].name }));

const renderPage = () => render(<MemoryRouter><ToastProvider><AdminResultsPage /></ToastProvider></MemoryRouter>);
const teamCells = () => screen.getAllByRole('row').slice(1).map((row) => within(row).getAllByRole('cell')[2].textContent);
const rowOf = (team) => screen.getByRole('cell', { name: team }).closest('tr');
const loaded = () => screen.findByRole('cell', { name: 'Arrays' });
const button = (name) => screen.getByRole('button', { name });

beforeAll(() => i18n.changeLanguage('en'));

beforeEach(() => {
  vi.mocked(resultsApi.list).mockReset().mockResolvedValue(RESULTS);
  vi.mocked(listTeams).mockReset().mockResolvedValue(TEAMS);
  vi.mocked(resultsApi.save).mockReset().mockResolvedValue({});
  vi.mocked(reorderResults).mockReset().mockResolvedValue(null);
  vi.mocked(resultsApi.remove).mockReset().mockResolvedValue(null);
  vi.mocked(getAdminSettings).mockReset().mockResolvedValue({ leaderboardPublished: false });
  vi.mocked(updateAdminSettings).mockReset()
    .mockImplementation(async ({ leaderboardPublished }) => ({ settings: { leaderboardPublished } }));
});

it('lists the results in their saved order with team names, falling back to the Bulgarian award', async () => {
  renderPage();
  await loaded();

  expect(teamCells()).toEqual(['Arrays', 'Bytes', 'Cache']);
  expect(within(rowOf('Arrays')).getByRole('cell', { name: 'Grand prize' })).toBeInTheDocument();
  expect(within(rowOf('Cache')).getByRole('cell', { name: 'Дизайн' })).toBeInTheDocument();
});

it('adds a result for a picked team, last in the order, with empty fields sent as null', async () => {
  const user = userEvent.setup();
  renderPage();
  await loaded();

  await user.click(button('NEW RESULT'));
  const dialog = screen.getByRole('dialog', { name: 'New result' });
  const picker = within(dialog).getByRole('combobox', { name: /Team/ });
  expect(within(picker).getAllByRole('option').map((option) => option.textContent)).toEqual(['Choose a team', 'Arrays', 'Bytes', 'Cache']);
  expect(within(dialog).getByRole('textbox', { name: /Order/ })).toHaveValue('6');
  await user.selectOptions(picker, 'Cache');
  await user.type(within(dialog).getByRole('textbox', { name: /Place/ }), '3');
  await user.type(within(dialog).getByRole('textbox', { name: /Award in English/ }), 'Best design');
  await user.click(within(dialog).getByRole('button', { name: 'SAVE' }));

  expect(resultsApi.save).toHaveBeenCalledWith(null, { teamId: 'c', place: 3, awardBg: null, awardEn: 'Best design', note: null, order: 6 });
  expect(await screen.findByText('Saved.')).toBeInTheDocument();
});

it('can’t start a new result before the list has loaded, so it still goes last', async () => {
  const user = userEvent.setup();
  renderPage();

  expect(button('NEW RESULT')).toBeDisabled();
  await loaded();
  await user.click(button('NEW RESULT'));
  expect(within(screen.getByRole('dialog')).getByRole('textbox', { name: /Order/ })).toHaveValue('6');
});

it('edits a result from its current values and can clear them', async () => {
  const user = userEvent.setup();
  renderPage();
  await loaded();

  await user.click(within(rowOf('Bytes')).getByRole('button', { name: /^EDIT/ }));
  const dialog = screen.getByRole('dialog', { name: 'Edit result' });
  expect(within(dialog).getByRole('combobox', { name: /Team/ })).toHaveValue('b');
  await user.clear(within(dialog).getByRole('textbox', { name: /Place/ }));
  await user.clear(within(dialog).getByRole('textbox', { name: /Note or score/ }));
  await user.click(within(dialog).getByRole('button', { name: 'SAVE' }));

  expect(resultsApi.save).toHaveBeenCalledWith(RESULTS_WITH_NAMES[1], { teamId: 'b', place: null, awardBg: null, awardEn: null, note: null });
});

it('sends a result’s order when the edit changes it', async () => {
  const user = userEvent.setup();
  renderPage();
  await loaded();

  await user.click(within(rowOf('Bytes')).getByRole('button', { name: /^EDIT/ }));
  const dialog = screen.getByRole('dialog', { name: 'Edit result' });
  const order = within(dialog).getByRole('textbox', { name: /Order/ });
  await user.clear(order);
  await user.type(order, '2');
  await user.click(within(dialog).getByRole('button', { name: 'SAVE' }));

  expect(vi.mocked(resultsApi.save).mock.lastCall[1]).toHaveProperty('order', 2);
});

it('doesn’t send the old order when a result is edited while a move is saving', async () => {
  vi.mocked(resultsApi.save).mockReturnValueOnce(new Promise(() => {})); // the move's first save
  const user = userEvent.setup();
  renderPage();
  await loaded();

  await user.click(button('Move up: Bytes'));
  await user.click(within(rowOf('Arrays')).getByRole('button', { name: /^EDIT/ }));
  const dialog = screen.getByRole('dialog', { name: 'Edit result' });
  await user.type(within(dialog).getByRole('textbox', { name: /Note or score/ }), '90 points');
  await user.click(within(dialog).getByRole('button', { name: 'SAVE' }));

  expect(vi.mocked(resultsApi.save).mock.lastCall[1]).toEqual({ teamId: 'a', place: 1, awardBg: 'Голямата награда', awardEn: 'Grand prize', note: '90 points' });
});

it('shows the server’s field errors next to their inputs', async () => {
  vi.mocked(resultsApi.save).mockRejectedValue({ code: 'validation_failed', fields: { teamId: 'invalid', order: 'too_high' } });
  const user = userEvent.setup();
  renderPage();
  await loaded();

  await user.click(button('NEW RESULT'));
  const dialog = screen.getByRole('dialog', { name: 'New result' });
  await user.selectOptions(within(dialog).getByRole('combobox', { name: /Team/ }), 'Arrays');
  await user.click(within(dialog).getByRole('button', { name: 'SAVE' }));

  expect(await within(dialog).findByRole('alert')).toHaveTextContent('Some of the details are not valid');
  expect(within(dialog).getByRole('combobox', { name: /Team/ })).toHaveAccessibleDescription('This isn’t filled in correctly. Check it.');
  expect(within(dialog).getByRole('textbox', { name: /Order/ })).toHaveAccessibleDescription(/Too high\./);
});

it.each([
  ['', null],
  ['1e', '1e'],
])('sends a number field left as “%s” for the server to check, not as 0 or empty', async (typed, sent) => {
  const user = userEvent.setup();
  renderPage();
  await loaded();

  await user.click(within(rowOf('Bytes')).getByRole('button', { name: /^EDIT/ }));
  const dialog = screen.getByRole('dialog', { name: 'Edit result' });
  for (const name of [/Place/, /Order/]) {
    const field = within(dialog).getByRole('textbox', { name });
    await user.clear(field);
    if (typed) await user.type(field, typed);
  }
  await user.click(within(dialog).getByRole('button', { name: 'SAVE' }));

  expect(vi.mocked(resultsApi.save).mock.lastCall[1]).toMatchObject({ place: sent, order: sent });
});

it('deletes a result after confirming', async () => {
  const user = userEvent.setup();
  renderPage();
  await loaded();

  await user.click(within(rowOf('Bytes')).getByRole('button', { name: /^DELETE/ }));
  const confirm = screen.getByRole('alertdialog', { name: 'Delete this result?' });
  expect(confirm).toHaveTextContent('“Bytes”');
  await user.click(within(confirm).getByRole('button', { name: 'DELETE' }));

  expect(resultsApi.remove).toHaveBeenCalledWith(RESULTS_WITH_NAMES[1]);
});

it('moves a result down and saves the whole new order in one request', async () => {
  const user = userEvent.setup();
  renderPage();
  await loaded();
  expect(button('Move up: Arrays')).toBeDisabled();
  expect(button('Move down: Cache')).toBeDisabled();
  vi.mocked(resultsApi.list).mockResolvedValue([
    { ...RESULTS[0], order: 1 }, { ...RESULTS[2], order: 2 }, { ...RESULTS[1], order: 3 },
  ]);

  await user.click(button('Move down: Bytes'));

  await waitFor(() => expect(teamCells()).toEqual(['Arrays', 'Cache', 'Bytes']));
  expect(reorderResults).toHaveBeenCalledTimes(1);
  expect(vi.mocked(reorderResults).mock.lastCall[0].map((result) => result.id)).toEqual(['r1', 'r3', 'r2']);
  expect(resultsApi.save).not.toHaveBeenCalled();
});

it('keeps the focus on the button that moved a result', async () => {
  const user = userEvent.setup();
  renderPage();
  await loaded();
  vi.mocked(resultsApi.list).mockResolvedValue([RESULTS[1], RESULTS[0], RESULTS[2]]);

  await user.click(button('Move down: Arrays'));

  await waitFor(() => expect(teamCells()).toEqual(['Bytes', 'Arrays', 'Cache']));
  await waitFor(() => expect(button('Move down: Arrays')).toHaveFocus());

  // back at the top the up arrow is disabled, so the focus goes to the other one
  vi.mocked(resultsApi.list).mockResolvedValue(RESULTS);
  await user.click(button('Move up: Arrays'));
  await waitFor(() => expect(teamCells()).toEqual(['Arrays', 'Bytes', 'Cache']));
  await waitFor(() => expect(button('Move down: Arrays')).toHaveFocus());
});

it('sends one move at a time, so a double click moves a result only once', async () => {
  vi.mocked(reorderResults).mockReturnValueOnce(new Promise(() => {})); // still saving
  const user = userEvent.setup();
  renderPage();
  await loaded();

  await user.dblClick(button('Move down: Arrays'));
  await user.click(button('Move up: Cache'));

  expect(reorderResults).toHaveBeenCalledTimes(1);
});

it('explains a failed move and shows what is saved', async () => {
  vi.mocked(reorderResults).mockRejectedValue({ code: 'results_changed' });
  const user = userEvent.setup();
  renderPage();
  await loaded();

  await user.click(button('Move up: Bytes'));

  expect(await screen.findByText(/changed by someone else, so the move wasn’t saved/)).toBeInTheDocument();
  expect(resultsApi.list).toHaveBeenCalledTimes(2);
  expect(teamCells()).toEqual(['Arrays', 'Bytes', 'Cache']);
});

it('doesn’t move results while a search hides some of them', async () => {
  const user = userEvent.setup();
  renderPage();
  await loaded();

  await user.type(screen.getByRole('searchbox', { name: 'Search' }), 'bytes');

  expect(button('Move up: Bytes')).toBeDisabled();
  expect(button('Move down: Bytes')).toBeDisabled();
});

it('publishes only after confirming, and can unpublish again', async () => {
  const user = userEvent.setup();
  renderPage();
  expect(await screen.findByText(/Not published/)).toBeInTheDocument();

  await user.click(button('PUBLISH'));
  await user.click(within(screen.getByRole('alertdialog', { name: 'Publish the leaderboard?' })).getByRole('button', { name: 'CANCEL' }));
  expect(updateAdminSettings).not.toHaveBeenCalled();

  await user.click(button('PUBLISH'));
  await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'PUBLISH' }));
  expect(updateAdminSettings).toHaveBeenLastCalledWith({ leaderboardPublished: true });
  expect(await screen.findByText(/everyone can see/)).toBeInTheDocument();

  await user.click(button('UNPUBLISH'));
  await user.click(within(screen.getByRole('alertdialog', { name: 'Hide the leaderboard?' })).getByRole('button', { name: 'UNPUBLISH' }));
  expect(updateAdminSettings).toHaveBeenLastCalledWith({ leaderboardPublished: false });
  expect(await screen.findByText(/Not published/)).toBeInTheDocument();
});

it('keeps the state and explains a refused publish', async () => {
  vi.mocked(updateAdminSettings).mockRejectedValue({ code: 'forbidden' });
  const user = userEvent.setup();
  renderPage();
  await screen.findByText(/Not published/);

  await user.click(button('PUBLISH'));
  await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'PUBLISH' }));

  expect(await screen.findByText(/You don’t have permission/)).toBeInTheDocument();
  expect(screen.getByText(/Not published/)).toBeInTheDocument();
  expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
});

it('tries again when the published state can’t be read', async () => {
  vi.mocked(getAdminSettings).mockRejectedValueOnce({ code: 'internal_error' });
  const user = userEvent.setup();
  renderPage();

  await user.click(await screen.findByRole('button', { name: 'TRY AGAIN' }));

  expect(await screen.findByText(/Not published/)).toBeInTheDocument();
});
