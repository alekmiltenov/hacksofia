import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { getAdminSettings, updateAdminSettings } from '../../api/adminApi.js';
import i18n from '../../i18n/i18n.js';
import { ToastProvider } from '../../ui/Toast.jsx';
import AdminSettingsPage from './AdminSettingsPage.jsx';

vi.mock('../../api/adminApi.js', () => ({ getAdminSettings: vi.fn(), updateAdminSettings: vi.fn() }));
const refreshSettings = vi.fn();
vi.mock('../../hooks/useEventContent.jsx', () => ({ useEventContent: () => ({ refreshSettings }) }));

const SETTINGS = {
  // Seconds, which the form doesn't show: an untouched date must not be sent back rounded
  registrationDeadline: '2027-01-15T21:59:59.000Z',
  startsAt: '2027-02-05T16:00:00.000Z',
  endsAt: null,
  locationBg: 'Кепитъл Форт, София',
  locationEn: null,
  discordUrl: null,
  mentorSelectionOpensAt: null,
  submissionDeadline: null,
  themeBg: 'Зелен град',
  themeEn: null,
  themeRevealed: false,
  bannerBg: null,
  bannerEn: null,
  leaderboardPublished: false,
  prizeEuros: 1000,
};

// What the server answers: the stored settings with the change applied
const respond = (body) => Promise.resolve({ settings: { ...SETTINGS, ...body } });

async function renderPage() {
  const user = userEvent.setup();
  render(
    <MemoryRouter>
      <ToastProvider>
        <a href="/teams">Teams</a>
        <AdminSettingsPage />
      </ToastProvider>
    </MemoryRouter>,
  );
  await screen.findByRole('form', { name: 'Settings' });
  return user;
}

const field = (name) => screen.getByLabelText(name, { selector: 'input' });
const saveButton = () => screen.getByRole('button', { name: 'SAVE CHANGES' });
// jsdom's user.type can't fill a datetime-local, so set its value the way the picker would
const pick = (name, value) => fireEvent.change(field(name), { target: { value } });

// true when the browser would ask before closing or reloading the tab
function asksBeforeClosing() {
  const event = new Event('beforeunload', { cancelable: true });
  window.dispatchEvent(event);
  return event.defaultPrevented;
}

beforeAll(() => i18n.changeLanguage('en'));

beforeEach(() => {
  vi.mocked(getAdminSettings).mockReset().mockResolvedValue(SETTINGS);
  vi.mocked(updateAdminSettings).mockReset().mockImplementation(respond);
  refreshSettings.mockReset();
});

it('shows the stored settings with dates in Sofia time, and nothing to save yet', async () => {
  await renderPage();

  expect(field('Registration deadline')).toHaveValue('2027-01-15T23:59');
  expect(field('Start')).toHaveValue('2027-02-05T18:00');
  expect(field('Start')).toHaveAttribute('max', '9999-12-31T23:59'); // or Chrome takes six digits for the year
  expect(field('End')).toHaveValue('');
  expect(field('Theme in Bulgarian')).toHaveValue('Зелен град');
  expect(field('Theme revealed')).not.toBeChecked();
  expect(saveButton()).toBeDisabled();
});

it('sends only what changed, with Sofia’s offset on dates, then says it saved', async () => {
  const user = await renderPage();

  pick('End', '2027-02-07T17:30');
  pick('Mentor selection opens', '2027-07-01T10:00');
  await user.type(field('Location in English'), '  Capital Fort, Sofia ');
  await user.click(saveButton());

  expect(updateAdminSettings).toHaveBeenCalledExactlyOnceWith({
    endsAt: '2027-02-07T17:30:00+02:00',
    mentorSelectionOpensAt: '2027-07-01T10:00:00+03:00',
    locationEn: 'Capital Fort, Sofia',
  });
  expect(await screen.findByText('Settings saved.')).toBeInTheDocument();
  expect(field('Location in English')).toHaveValue('Capital Fort, Sofia');
  expect(saveButton()).toBeDisabled();
  // The header banner and the event facts load the saved settings again
  expect(refreshSettings).toHaveBeenCalledOnce();
});

it('clears a date and a text with null', async () => {
  const user = await renderPage();

  await user.click(screen.getByRole('button', { name: 'CLEAR: Registration deadline' }));
  expect(field('Registration deadline')).toHaveFocus();
  await user.clear(field('Location in Bulgarian'));
  await user.click(saveButton());

  expect(updateAdminSettings).toHaveBeenCalledWith({ registrationDeadline: null, locationBg: null });
});

it('changes the prize, and clears it with null', async () => {
  const user = await renderPage();

  expect(field('Prize in euros')).toHaveValue('1000');
  expect(field('Prize in euros')).toHaveAccessibleDescription(/“€1,000\+”.*hide the prize/);
  await user.clear(field('Prize in euros'));
  await user.type(field('Prize in euros'), ' 2500 ');
  await user.click(saveButton());
  expect(updateAdminSettings).toHaveBeenLastCalledWith({ prizeEuros: 2500 });

  await user.clear(field('Prize in euros'));
  await user.click(saveButton());
  expect(updateAdminSettings).toHaveBeenLastCalledWith({ prizeEuros: null });
});

it('lets the server refuse a prize that is not a whole number instead of clearing it', async () => {
  vi.mocked(updateAdminSettings).mockRejectedValue({ code: 'validation_failed', fields: { prizeEuros: 'invalid' } });
  const user = await renderPage();

  await user.clear(field('Prize in euros'));
  await user.type(field('Prize in euros'), '10.5');
  await user.click(saveButton());

  expect(updateAdminSettings).toHaveBeenCalledExactlyOnceWith({ prizeEuros: '10.5' });
  expect(await screen.findByRole('link', { name: 'Prize in euros: This isn’t filled in correctly. Check it.' })).toBeInTheDocument();
});

it('has nothing to save once an edit is undone or is only spaces', async () => {
  const user = await renderPage();

  await user.type(field('Theme in Bulgarian'), '  ');
  expect(saveButton()).toBeDisabled();

  await user.type(field('Theme in Bulgarian'), '!');
  expect(saveButton()).toBeEnabled();
  await user.type(field('Theme in Bulgarian'), '{Backspace}');
  expect(saveButton()).toBeDisabled();
});

it('keeps what was typed while the save was on its way', async () => {
  let answer;
  vi.mocked(updateAdminSettings).mockImplementation((body) => new Promise((resolve) => {
    answer = () => resolve(respond(body));
  }));
  const user = await renderPage();

  await user.type(field('Banner in English'), 'Hello');
  await user.type(field('Location in English'), 'Sofia  ');
  await user.click(saveButton());
  await user.type(field('Banner in English'), ' all');
  await act(async () => answer());

  expect(field('Banner in English')).toHaveValue('Hello all');
  // Untouched since the request left, so it shows what the server stored
  expect(field('Location in English')).toHaveValue('Sofia');
  expect(saveButton()).toBeEnabled();
});

it('asks before revealing the theme or publishing the leaderboard', async () => {
  const user = await renderPage();

  await user.click(field('Theme revealed'));
  await user.click(field('Leaderboard published'));
  await user.click(saveButton());
  const confirm = screen.getByRole('alertdialog', { name: 'Make it public?' });
  expect(confirm).toHaveTextContent('The theme becomes visible to everyone.');
  expect(confirm).toHaveTextContent('The leaderboard results become visible to everyone.');

  await user.click(within(confirm).getByRole('button', { name: 'CANCEL' }));
  expect(updateAdminSettings).not.toHaveBeenCalled();
  expect(field('Theme revealed')).toBeChecked();

  await user.click(saveButton());
  await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'PUBLISH' }));
  expect(updateAdminSettings).toHaveBeenCalledExactlyOnceWith({ themeRevealed: true, leaderboardPublished: true });
  expect(await screen.findByText('Settings saved.')).toBeInTheDocument();
});

it('hides the theme or unpublishes without asking', async () => {
  vi.mocked(getAdminSettings).mockResolvedValue({ ...SETTINGS, themeRevealed: true, leaderboardPublished: true });
  const user = await renderPage();

  await user.click(field('Theme revealed'));
  await user.click(field('Leaderboard published'));
  await user.click(saveButton());

  expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  expect(updateAdminSettings).toHaveBeenCalledWith({ themeRevealed: false, leaderboardPublished: false });
});

it('shows the server’s field errors next to their inputs and keeps the edits', async () => {
  vi.mocked(updateAdminSettings).mockRejectedValue({ code: 'validation_failed', fields: { discordUrl: 'invalid' } });
  const user = await renderPage();

  await user.type(field('Discord link'), 'http://discord.gg/x');
  await user.click(saveButton());

  expect(await screen.findByRole('link', { name: 'Discord link: This isn’t filled in correctly. Check it.' })).toBeInTheDocument();
  expect(field('Discord link')).toHaveAttribute('aria-invalid', 'true');
  expect(field('Discord link')).toHaveAccessibleDescription(/This isn’t filled in correctly\./);
  expect(field('Discord link')).toHaveValue('http://discord.gg/x');

  await user.clear(field('Discord link'));
  expect(screen.queryByRole('link', { name: /Discord link/ })).not.toBeInTheDocument();
});

it('explains an end before the start next to the end date', async () => {
  vi.mocked(updateAdminSettings).mockRejectedValue({ code: 'validation_failed', fields: { endsAt: 'before_start' } });
  const user = await renderPage();

  pick('End', '2027-02-01T10:00');
  await user.click(saveButton());

  expect(field('End')).toHaveAccessibleDescription(/The event can’t end before it starts\./);
  expect(field('End')).toHaveValue('2027-02-01T10:00');
});

it('explains a refused save by its code', async () => {
  vi.mocked(updateAdminSettings).mockRejectedValue({ code: 'payload_too_large' });
  const user = await renderPage();

  await user.type(field('Banner in English'), 'Hello');
  await user.click(saveButton());

  expect(await screen.findByRole('alert')).toHaveTextContent('That’s too much data to send.');
  expect(screen.queryByText('Settings saved.')).not.toBeInTheDocument();
  expect(saveButton()).toBeEnabled();
  expect(refreshSettings).not.toHaveBeenCalled();
});

it('asks before leaving with unsaved changes, and not once they are saved', async () => {
  const user = await renderPage();
  expect(asksBeforeClosing()).toBe(false);

  await user.type(field('Banner in English'), 'Hello');
  expect(asksBeforeClosing()).toBe(true);
  await user.click(screen.getByRole('link', { name: 'Teams' }));
  const confirm = screen.getByRole('alertdialog', { name: 'Leave without saving?' });
  expect(confirm).toHaveTextContent('The settings have unsaved changes.');
  await user.click(within(confirm).getByRole('button', { name: 'STAY' }));
  expect(field('Banner in English')).toHaveValue('Hello');

  await user.click(saveButton());
  await screen.findByText('Settings saved.');
  expect(asksBeforeClosing()).toBe(false);
});

it('still asks after a failed save', async () => {
  vi.mocked(updateAdminSettings).mockRejectedValue({ code: 'payload_too_large' });
  const user = await renderPage();

  await user.type(field('Banner in English'), 'Hello');
  await user.click(saveButton());

  await screen.findByRole('alert');
  expect(asksBeforeClosing()).toBe(true);
});

it('does not send a time that Sofia’s spring change skips', async () => {
  const user = await renderPage();

  pick('Submission deadline', '2027-03-28T03:30');
  await user.click(saveButton());

  expect(updateAdminSettings).not.toHaveBeenCalled();
  expect(field('Submission deadline')).toHaveAccessibleDescription(/isn’t a valid time in Sofia/);
});

it('does not send a half-typed date as a cleared one', async () => {
  const user = await renderPage();
  // What a browser reports when part of a date is erased; jsdom never does
  const input = field('Start');
  pick('Start', '');
  Object.defineProperty(input, 'validity', { value: { badInput: true } });
  await user.click(saveButton());

  expect(updateAdminSettings).not.toHaveBeenCalled();
  expect(input).toHaveAttribute('aria-invalid', 'true');
  expect(input).toHaveAccessibleDescription(/Fill in the whole date and time, or erase all of it\./);
});

it('previews the banner and theme in both languages as they are typed', async () => {
  const user = await renderPage();
  const preview = screen.getByRole('region', { name: 'Preview' });
  const [bg, en] = within(preview).getAllByRole('figure');

  expect(preview).toHaveTextContent('The theme isn’t revealed yet');
  expect(bg).toHaveTextContent('No banner');
  await user.type(field('Banner in Bulgarian'), 'Записването е отворено');
  // English falls back to Bulgarian, as on the public site
  expect(within(en).getByText('Записването е отворено')).toHaveClass('site-banner');
  await user.type(field('Banner in English'), 'Sign-ups are open');
  expect(within(en).getByText('Sign-ups are open')).toBeInTheDocument();
  expect(within(bg).getByText('Записването е отворено')).toBeInTheDocument();
  expect(en).toHaveTextContent('THEMEЗЕЛЕН ГРАД');
});

it('explains a failed load and tries again', async () => {
  vi.mocked(getAdminSettings).mockRejectedValueOnce({ code: 'forbidden' });
  const user = userEvent.setup();
  render(<MemoryRouter><ToastProvider><AdminSettingsPage /></ToastProvider></MemoryRouter>);

  expect(await screen.findByRole('alert')).toHaveTextContent('You don’t have permission');
  await user.click(screen.getByRole('button', { name: 'TRY AGAIN' }));
  expect(await screen.findByRole('form', { name: 'Settings' })).toBeInTheDocument();
});
