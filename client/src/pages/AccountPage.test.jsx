import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../api/client.js';
import { deleteMe, getMe, signOut, updateMe } from '../api/hackathonApi.js';
import { SessionProvider } from '../hooks/useSession.jsx';
import i18n from '../i18n/i18n.js';
import { ToastProvider } from '../ui/Toast.jsx';
import AccountPage from './AccountPage.jsx';

vi.mock('../api/hackathonApi.js', () => ({
  deleteMe: vi.fn(),
  getMe: vi.fn(),
  signOut: vi.fn(),
  updateMe: vi.fn(),
}));

const { eventContent } = vi.hoisted(() => ({ eventContent: { refreshSettings: vi.fn() } }));
vi.mock('../hooks/useEventContent.jsx', () => ({ useEventContent: () => eventContent }));

const SIGNED_OUT = { user: null, team: null, joinRequests: [], invitations: [] };
const NEW_USER = {
  id: 'u1',
  email: 'ana@example.com',
  name: '',
  school: null,
  grade: null,
  skills: [],
  github: null,
  bio: null,
  tshirtSize: null,
  allergies: null,
  phone: null,
  termsVersion: null,
  termsAcceptedAt: null,
  allergiesConsentAt: null,
  locale: 'bg',
  isProfileComplete: false,
};
const COMPLETE_USER = {
  ...NEW_USER,
  name: 'Ana Petrova',
  school: 'SMG',
  grade: '11',
  skills: ['frontend'],
  tshirtSize: 'M',
  phone: '+359888123456',
  termsVersion: '2026-12-15',
  termsAcceptedAt: '2026-12-15T10:00:00.000Z',
  isProfileComplete: true,
};
const signedIn = (user, team = null) => ({ ...SIGNED_OUT, user, team });

function Landed() {
  const { pathname } = useLocation();
  return <p>landed on {pathname}</p>;
}

function renderPage() {
  render(
    <SessionProvider>
      <MemoryRouter initialEntries={['/account']}>
        <ToastProvider>
          <Routes>
            <Route path="/account" element={<AccountPage />} />
            <Route path="*" element={<Landed />} />
          </Routes>
        </ToastProvider>
      </MemoryRouter>
    </SessionProvider>,
  );
}

// Labels end in a * when the field is required
const field = (label) => screen.getByLabelText(new RegExp(`^${label}`));
const termsBox = () => screen.getByRole('checkbox', { name: /^I’m at least 14 years old/ });
const allergiesBox = () => screen.queryByRole('checkbox', { name: /^I agree that the organizers may store/ });
const saveButton = () => screen.findByRole('button', { name: 'SAVE PROFILE' });

beforeEach(async () => {
  await i18n.changeLanguage('en');
  Element.prototype.scrollIntoView = vi.fn(); // jsdom has no scrolling
  eventContent.termsVersion = '2026-12-15';
  eventContent.refreshSettings.mockReset();
  vi.mocked(getMe).mockReset().mockResolvedValue(signedIn(NEW_USER));
  vi.mocked(updateMe).mockReset();
  vi.mocked(deleteMe).mockReset().mockResolvedValue(undefined);
  vi.mocked(signOut).mockReset().mockResolvedValue(undefined);
});

it('offers a retry when the session can’t be read, instead of asking a signed-in person to sign in', async () => {
  vi.mocked(getMe).mockRejectedValue(new ApiError(502, 'internal_error', 'down'));
  renderPage();

  expect(await screen.findByRole('alert')).toHaveTextContent(i18n.t('errors.internal_error'));
  expect(screen.queryByRole('link', { name: 'SIGN IN' })).not.toBeInTheDocument();
  vi.mocked(getMe).mockResolvedValue(signedIn(COMPLETE_USER));
  await userEvent.click(screen.getByRole('button', { name: 'TRY AGAIN' }));
  expect(await screen.findByRole('heading', { name: /Ana Petrova/ })).toBeInTheDocument();
});

it('explains why a new account has to finish its profile', async () => {
  renderPage();

  expect(await screen.findByRole('alert')).toHaveTextContent('You can create or join a team once');
  expect(screen.getByText('Visible only to you and the organizers.')).toBeInTheDocument();
  expect(field('Email')).toHaveValue('ana@example.com');
  expect(field('Email')).toHaveAttribute('readonly');
});

it('shows the form’s own checks next to the fields and saves nothing', async () => {
  renderPage();
  await saveButton();
  await userEvent.type(field('Name'), 'A');
  await userEvent.type(field('Phone'), '0888 1');

  await userEvent.click(await saveButton());

  expect(field('Name')).toHaveAccessibleDescription(expect.stringContaining('Too short.'));
  expect(field('Phone')).toHaveAccessibleDescription(expect.stringContaining('This isn’t filled in correctly. Check it.'));
  expect(field('School or university')).toHaveAccessibleDescription(expect.stringContaining('Fill this in.'));
  expect(screen.getByRole('group', { name: /Skills/ })).toHaveAccessibleDescription(expect.stringContaining('Fill this in.'));
  expect(updateMe).not.toHaveBeenCalled();
  // Save is far below the errors, so the first invalid field is brought into view and focused
  expect(field('Name')).toHaveFocus();
  expect(field('Name').scrollIntoView).toHaveBeenCalled();
});

it('shows the backend’s validation_failed fields next to the right inputs', async () => {
  vi.mocked(getMe).mockResolvedValue(signedIn({ ...COMPLETE_USER, github: 'ana' }));
  vi.mocked(updateMe).mockRejectedValue({ code: 'validation_failed', fields: { phone: 'invalid', 'skills.0': 'invalid', github: 'too_long' } });
  renderPage();

  await userEvent.click(await saveButton());

  expect(await screen.findByText('Fix 3 fields to save')).toBeInTheDocument();
  expect(field('Phone')).toHaveAccessibleDescription(expect.stringContaining('This isn’t filled in correctly. Check it.'));
  expect(field('GitHub username')).toHaveAccessibleDescription(expect.stringContaining('Too long.'));
  expect(screen.getByRole('group', { name: /Skills/ })).toHaveAccessibleDescription(expect.stringContaining('This isn’t filled in correctly. Check it.'));
  expect(field('Name')).not.toHaveAccessibleDescription(expect.stringContaining('This isn’t filled in correctly. Check it.'));
  await waitFor(() => expect(field('GitHub username')).toHaveFocus());
  expect(field('GitHub username').scrollIntoView).toHaveBeenCalled();
  // Focus is on a field, so the summary is announced as an alert
  expect(screen.getByText('Fix 3 fields to save').closest('.ui-alert')).toHaveAttribute('role', 'alert');
});

it('drops the "check them" message once the field the server refused is corrected', async () => {
  vi.mocked(getMe).mockResolvedValue(signedIn(COMPLETE_USER));
  vi.mocked(updateMe).mockRejectedValue({ code: 'validation_failed', fields: { name: 'invalid' } });
  renderPage();
  await userEvent.click(await saveButton());
  await screen.findByText('Fix 1 field to save');

  await userEvent.type(field('Name'), 'x');

  expect(screen.queryByText('Fix 1 field to save')).not.toBeInTheDocument();
  expect(screen.queryByText(/not valid/)).not.toBeInTheDocument();
});

it('keeps text typed while the profile is saving', async () => {
  vi.mocked(getMe).mockResolvedValue(signedIn(COMPLETE_USER));
  let finishSave;
  vi.mocked(updateMe).mockReturnValue(new Promise((resolve) => { finishSave = resolve; }));
  renderPage();
  await userEvent.type(await screen.findByLabelText('About you'), 'first');
  await userEvent.click(await saveButton());
  await waitFor(() => expect(updateMe).toHaveBeenCalled());

  await userEvent.type(field('About you'), ' typed while saving');
  await act(async () => finishSave(signedIn({ ...COMPLETE_USER, bio: 'first' })));

  expect(await screen.findByText('Profile saved.')).toBeInTheDocument();
  expect(field('About you')).toHaveValue('first typed while saving');
});

it('moves focus to the summary when the backend’s field errors aren’t on this form', async () => {
  vi.mocked(getMe).mockResolvedValue(signedIn(COMPLETE_USER));
  vi.mocked(updateMe).mockRejectedValue({ code: 'validation_failed', fields: { locale: 'invalid' } });
  renderPage();

  await userEvent.click(await saveButton());

  const summary = (await screen.findByText('Fix 1 field to save')).closest('.ui-alert');
  await waitFor(() => expect(summary).toHaveFocus());
  expect(summary).not.toHaveAttribute('role'); // focus reads it out; as an alert too it would be read twice
});

it('moves focus to the message when saving the profile fails without field errors', async () => {
  vi.mocked(getMe).mockResolvedValue(signedIn(COMPLETE_USER));
  vi.mocked(updateMe).mockRejectedValue({ code: 'internal_error' });
  renderPage();

  await userEvent.click(await saveButton());

  const box = (await screen.findByText('Something went wrong on our side. Please try again in a moment.')).closest('.ui-alert');
  await waitFor(() => expect(box).toHaveFocus());
  expect(box).not.toHaveAttribute('role'); // focus reads it out; as an alert too it would be read twice
});

it('saves trimmed values, clears emptied optional fields and refreshes the session', async () => {
  vi.mocked(getMe).mockResolvedValueOnce(signedIn({ ...NEW_USER, bio: 'Old bio' })).mockResolvedValue(signedIn({ ...COMPLETE_USER, locale: 'en' }));
  vi.mocked(updateMe).mockResolvedValue(signedIn(COMPLETE_USER));
  renderPage();
  await saveButton();

  await userEvent.type(field('Name'), '  Ana Petrova ');
  await userEvent.type(field('School or university'), 'SMG');
  await userEvent.selectOptions(field('Grade or year'), 'Grade 11');
  await userEvent.click(screen.getByRole('checkbox', { name: 'Frontend' }));
  await userEvent.clear(field('About you'));
  await userEvent.type(field('Phone'), '+359 (88) 812-3456');
  await userEvent.click(screen.getByRole('radio', { name: 'M' }));
  await userEvent.click(termsBox());
  await userEvent.click(await saveButton());

  expect(updateMe).toHaveBeenCalledWith({
    name: 'Ana Petrova',
    school: 'SMG',
    grade: '11',
    skills: ['frontend'],
    github: null,
    bio: null,
    tshirtSize: 'M',
    allergies: null,
    phone: '+359888123456',
    termsVersion: '2026-12-15',
    locale: 'en', // the first save takes the site's language
  });
  expect(await screen.findByText('Profile saved.')).toBeInTheDocument();
  expect(getMe).toHaveBeenCalledTimes(3); // the first read, the check before saving, the read after
  expect(screen.queryByText('Finish your profile')).not.toBeInTheDocument();

  await userEvent.click(screen.getByRole('tab', { name: 'Language' }));
  expect(screen.getByRole('radio', { name: 'English' })).toBeChecked();
});

it('stores Bulgarian when the first save happens on the Bulgarian site', async () => {
  vi.mocked(getMe).mockResolvedValue(signedIn({ ...COMPLETE_USER, school: null, termsVersion: null, locale: 'en', isProfileComplete: false }));
  vi.mocked(updateMe).mockResolvedValue(signedIn(COMPLETE_USER));
  await i18n.changeLanguage('bg');
  renderPage();

  await userEvent.type(await screen.findByLabelText(/^Училище или университет/), 'СМГ');
  await userEvent.click(screen.getByRole('checkbox', { name: /^Имам поне 14 години/ }));
  await userEvent.click(await screen.findByRole('button', { name: 'ЗАПАЗИ ПРОФИЛА' }));
  expect(updateMe).toHaveBeenCalledWith(expect.objectContaining({ locale: 'bg' }));
});

it('leaves the language alone when a complete profile is saved again', async () => {
  vi.mocked(getMe).mockResolvedValue(signedIn(COMPLETE_USER));
  vi.mocked(updateMe).mockResolvedValue(signedIn(COMPLETE_USER));
  renderPage();
  await saveButton();

  await userEvent.type(field('About you'), 'Hi');
  await userEvent.click(await saveButton());

  expect(await screen.findByText('Profile saved.')).toBeInTheDocument();
  expect(updateMe.mock.calls[0][0]).not.toHaveProperty('locale');
});

it('takes away a field’s error as soon as that field changes, without moving the focus', async () => {
  renderPage();
  await saveButton();
  await userEvent.click(await saveButton());
  expect(await screen.findByText('Fix 7 fields to save')).toBeInTheDocument();
  expect(field('Name')).toHaveFocus();

  await userEvent.type(field('School or university'), 'SMG');

  expect(field('School or university')).not.toHaveAccessibleDescription(expect.stringContaining('Fill this in.'));
  expect(field('Name')).toHaveAccessibleDescription(expect.stringContaining('Fill this in.'));
  expect(screen.getByText('Fix 6 fields to save')).toBeInTheDocument();
  expect(field('School or university')).toHaveFocus();
  await userEvent.click(screen.getByRole('checkbox', { name: 'Frontend' }));
  await userEvent.click(screen.getByRole('radio', { name: 'M' }));
  expect(screen.getByText('Fix 4 fields to save')).toBeInTheDocument();
});

it('keeps unsaved profile edits when the tab is shown again', async () => {
  renderPage();
  await saveButton();
  await userEvent.type(field('Name'), 'Ana');

  await act(async () => document.dispatchEvent(new Event('visibilitychange')));

  expect(getMe).toHaveBeenCalledTimes(2);
  expect(field('Name')).toHaveValue('Ana');
});

describe('when another tab switched to another account', () => {
  const BORIS = { ...COMPLETE_USER, id: 'u2', name: 'Boris Ivanov', email: 'boris@example.com' };
  const message = 'You signed in or out in another tab, so nothing was sent. Check which account is open and try again.';

  // The first read shows Ana; the check right before the action finds Boris
  function openAsAna() {
    vi.mocked(getMe).mockResolvedValueOnce(signedIn(COMPLETE_USER)).mockResolvedValue(signedIn(BORIS));
    renderPage();
  }

  it('sends nothing on Save, and the form shows the account signed in now, not what was typed', async () => {
    openAsAna();
    await userEvent.type(await screen.findByLabelText('About you'), 'Ana’s own words');

    await userEvent.click(await saveButton());

    expect(updateMe).not.toHaveBeenCalled();
    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: /Boris Ivanov/ })).toBeInTheDocument();
    expect(field('Name')).toHaveValue('Boris Ivanov');
    expect(field('About you')).toHaveValue('');
  });

  it('sends nothing when the language is chosen', async () => {
    openAsAna();
    await userEvent.click(await screen.findByRole('tab', { name: 'Language' }));

    await userEvent.click(screen.getByRole('radio', { name: 'English' })); // Ana's language is Bulgarian

    expect(updateMe).not.toHaveBeenCalled();
    expect(await screen.findByText(message)).toBeInTheDocument();
  });

  it('keeps the confirm step open when CANCEL is pressed during the check', async () => {
    let answerCheck;
    vi.mocked(getMe).mockResolvedValueOnce(signedIn(COMPLETE_USER)).mockReturnValue(new Promise((resolve) => { answerCheck = resolve; }));
    renderPage();
    await userEvent.click(await screen.findByRole('tab', { name: 'Danger zone' }));
    await userEvent.click(screen.getByRole('button', { name: 'DELETE MY ACCOUNT' }));
    await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'DELETE' }));

    await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'CANCEL' }));
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
    await act(async () => answerCheck(signedIn(COMPLETE_USER)));
    expect(deleteMe).toHaveBeenCalledOnce();
  });

  it('deletes nothing', async () => {
    openAsAna();
    await userEvent.click(await screen.findByRole('tab', { name: 'Danger zone' }));
    await userEvent.click(screen.getByRole('button', { name: 'DELETE MY ACCOUNT' }));
    await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'DELETE' }));

    expect(deleteMe).not.toHaveBeenCalled();
    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(signOut).not.toHaveBeenCalled();
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });
});

describe('consents', () => {
  const AGREED_BEFORE = { ...COMPLETE_USER, termsVersion: '2026-01-01', isProfileComplete: false };

  it('asks someone who agreed to an older version again, and keeps their language', async () => {
    vi.mocked(getMe).mockResolvedValueOnce(signedIn(AGREED_BEFORE)).mockResolvedValueOnce(signedIn(AGREED_BEFORE)).mockResolvedValue(signedIn(COMPLETE_USER));
    vi.mocked(updateMe).mockResolvedValue(signedIn(COMPLETE_USER));
    renderPage();
    expect(await screen.findByText('The event rules or the privacy policy have changed')).toBeInTheDocument();
    await userEvent.click(await saveButton());

    expect(termsBox()).not.toBeChecked();
    expect(termsBox()).toHaveFocus();
    expect(screen.getByText('Tick this box to save your profile.')).toBeInTheDocument();
    expect(updateMe).not.toHaveBeenCalled();
    expect(screen.getByRole('link', { name: 'event rules' })).toHaveAttribute('target', '_blank');
    expect(screen.getByRole('link', { name: 'privacy policy' })).toHaveAttribute('href', '/privacy');

    await userEvent.click(termsBox());
    await userEvent.click(await saveButton());

    expect(await screen.findByText(/on 15 December 2026\.$/)).toBeInTheDocument();
    expect(updateMe.mock.calls[0][0]).toMatchObject({ termsVersion: '2026-12-15' });
    expect(updateMe.mock.calls[0][0]).not.toHaveProperty('locale');
    expect(screen.queryByRole('checkbox', { name: /14 years/ })).not.toBeInTheDocument();
  });

  it('gets the newer version the server has and asks for it, without a reload', async () => {
    vi.mocked(getMe).mockResolvedValue(signedIn(AGREED_BEFORE));
    vi.mocked(updateMe).mockRejectedValue({ code: 'validation_failed', fields: { termsVersion: 'invalid' } });
    renderPage();
    await saveButton();
    await userEvent.click(termsBox());
    eventContent.refreshSettings.mockClear();
    await userEvent.click(await saveButton());

    expect(await screen.findByRole('group', { name: /^Rules and privacy/ })).toHaveAccessibleDescription(expect.stringContaining('have just changed'));
    expect(eventContent.refreshSettings).toHaveBeenCalledOnce();
    expect(termsBox()).not.toBeChecked();
    expect(termsBox()).toHaveFocus();
  });

  it('reads the settings again once the profile stops being complete', async () => {
    vi.mocked(getMe).mockResolvedValueOnce(signedIn(COMPLETE_USER)).mockResolvedValue(signedIn({ ...COMPLETE_USER, isProfileComplete: false }));
    renderPage();
    await saveButton();
    expect(eventContent.refreshSettings).not.toHaveBeenCalled();

    await act(async () => document.dispatchEvent(new Event('visibilitychange')));
    expect(eventContent.refreshSettings).toHaveBeenCalledOnce();
  });

  it.each([
    ['never agreed', { ...AGREED_BEFORE, termsVersion: null, termsAcceptedAt: null }],
    ['agreed to an older version', AGREED_BEFORE],
  ])('can’t be given while the settings are missing by someone who %s; a save asks for them again', async (_, user) => {
    eventContent.termsVersion = null;
    vi.mocked(getMe).mockResolvedValue(signedIn(user));
    renderPage();
    await saveButton();
    expect(termsBox()).toBeDisabled();
    expect(screen.getByText(/once the rules have loaded/)).toBeInTheDocument();

    eventContent.refreshSettings.mockResolvedValueOnce(false);
    await userEvent.click(await saveButton());
    expect(document.activeElement).toHaveTextContent('The event rules haven’t loaded, so your profile isn’t saved yet.');

    eventContent.refreshSettings.mockImplementationOnce(async () => {
      eventContent.termsVersion = '2026-12-15';
      return true;
    });
    await userEvent.click(await saveButton());
    expect(termsBox()).toHaveFocus();
    expect(screen.getByText('Tick this box to save your profile.')).toBeInTheDocument();
    expect(screen.queryByText(/haven’t loaded/)).not.toBeInTheDocument();
    expect(updateMe).not.toHaveBeenCalled();
  });

  it('doesn’t ask someone who has agreed while the settings are missing', async () => {
    eventContent.termsVersion = null;
    vi.mocked(getMe).mockResolvedValue(signedIn(COMPLETE_USER));
    renderPage();
    await saveButton();
    expect(screen.getByText(/on 15 December 2026\.$/)).toBeInTheDocument();
  });

  it('asks about the allergies only while there are some, and needs a yes', async () => {
    vi.mocked(getMe).mockResolvedValue(signedIn(COMPLETE_USER));
    vi.mocked(updateMe).mockResolvedValue(signedIn(COMPLETE_USER));
    renderPage();
    await saveButton();
    expect(allergiesBox()).not.toBeInTheDocument();

    await userEvent.type(field('Food allergies'), 'Nuts');
    expect(allergiesBox()).not.toBeChecked();
    await userEvent.click(await saveButton());
    expect(screen.getByText('Tick this box, or empty the allergies field.')).toBeInTheDocument();
    expect(updateMe).not.toHaveBeenCalled();

    await userEvent.clear(field('Food allergies'));
    expect(screen.queryByText('Fix 1 field to save')).not.toBeInTheDocument();
    await userEvent.type(field('Food allergies'), 'Nuts');
    await userEvent.click(allergiesBox());
    await userEvent.click(await saveButton());
    expect(updateMe).toHaveBeenCalledWith(expect.objectContaining({ allergies: 'Nuts', allergiesConsent: true }));
  });

  it('keeps an earlier yes to the allergies ticked', async () => {
    const user = { ...COMPLETE_USER, allergies: 'Nuts', allergiesConsentAt: '2026-12-15T10:00:00.000Z' };
    vi.mocked(getMe).mockResolvedValue(signedIn(user));
    vi.mocked(updateMe).mockResolvedValue(signedIn(user));
    renderPage();
    await saveButton();
    expect(allergiesBox()).toBeChecked();

    await userEvent.click(await saveButton());
    expect(updateMe).toHaveBeenCalledWith(expect.objectContaining({ allergies: 'Nuts', allergiesConsent: true }));
    expect(updateMe.mock.calls[0][0]).not.toHaveProperty('termsVersion');
  });
});

it('keeps unsaved profile edits when switching tabs', async () => {
  renderPage();
  await saveButton();
  await userEvent.type(field('Name'), 'Ana');

  await userEvent.click(screen.getByRole('tab', { name: 'Language' }));
  await userEvent.click(screen.getByRole('tab', { name: 'Profile' }));

  expect(field('Name')).toHaveValue('Ana');
});

describe('when the window crosses the phone width', () => {
  // jsdom has no layout: the test says which side of 640px the window is on
  const phone = Object.assign(new EventTarget(), { matches: false });

  async function cross(isPhone) {
    // The page adds its listener in an effect, which may run after the page shows
    await waitFor(() => expect(phone.addEventListener).toHaveBeenCalled());
    phone.matches = isPhone;
    act(() => phone.dispatchEvent(new Event('change')));
  }

  beforeEach(() => {
    phone.matches = false;
    vi.spyOn(phone, 'addEventListener');
    vi.stubGlobal('matchMedia', () => phone);
  });
  afterEach(() => {
    vi.mocked(phone.addEventListener).mockRestore();
    vi.unstubAllGlobals();
  });

  it('moves focus from a field to its part’s heading, and from there back to the tab', async () => {
    renderPage();
    await saveButton();
    await userEvent.type(field('Name'), 'Ana');

    await cross(true);
    expect(screen.getByRole('heading', { name: 'Profile' })).toHaveFocus();
    expect(field('Name')).toHaveValue('Ana');

    await cross(false);
    expect(screen.getByRole('tab', { name: 'Profile' })).toHaveFocus();
    expect(field('Name')).toHaveValue('Ana');
  });

  it('opens the tab of the part that had the focus', async () => {
    phone.matches = true;
    renderPage();
    await saveButton();
    screen.getByRole('radio', { name: 'English' }).focus();

    await cross(false);
    expect(screen.getByRole('tab', { name: 'Language' })).toHaveFocus();
    expect(screen.getByRole('tab', { name: 'Language' })).toHaveAttribute('aria-selected', 'true');
  });

  it.each([
    ['tabs to headings', false, 'heading'],
    ['headings to tabs', true, 'tab'],
  ])('moves focus out of a part’s open dialog, which closes: %s', async (_, isPhone, role) => {
    phone.matches = isPhone;
    renderPage();
    await saveButton();
    if (!isPhone) await userEvent.click(screen.getByRole('tab', { name: 'Danger zone' }));
    await userEvent.click(screen.getByRole('button', { name: 'DELETE MY ACCOUNT' }));
    expect(screen.getByRole('button', { name: 'CANCEL' })).toHaveFocus();

    await cross(!isPhone);
    expect(screen.getByRole(role, { name: 'Danger zone' })).toHaveFocus();
  });

  it('leaves focus outside the parts alone', async () => {
    vi.mocked(getMe).mockResolvedValue(signedIn(COMPLETE_USER));
    renderPage();
    const createTeam = await screen.findByRole('link', { name: i18n.t('account.createTeam') });

    createTeam.focus();
    await cross(true);
    expect(createTeam).toHaveFocus();

    createTeam.blur();
    await cross(false);
    expect(document.body).toHaveFocus();
  });
});

it('deletes the account after the confirm step, signs out and goes home', async () => {
  renderPage();
  await userEvent.click(await screen.findByRole('tab', { name: 'Danger zone' }));
  await userEvent.click(screen.getByRole('button', { name: 'DELETE MY ACCOUNT' }));

  const dialog = screen.getByRole('alertdialog', { name: 'Delete your account?' });
  await userEvent.click(within(dialog).getByRole('button', { name: 'CANCEL' }));
  expect(deleteMe).not.toHaveBeenCalled();

  await userEvent.click(screen.getByRole('button', { name: 'DELETE MY ACCOUNT' }));
  await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'DELETE' }));

  expect(await screen.findByText('landed on /')).toBeInTheDocument();
  expect(deleteMe).toHaveBeenCalledOnce();
  expect(signOut).toHaveBeenCalledOnce();
});

it('explains that a leader with members has to hand the team over first', async () => {
  vi.mocked(getMe).mockResolvedValue(signedIn(COMPLETE_USER, { id: 't7', name: 'Rakia', members: [] }));
  vi.mocked(deleteMe).mockRejectedValue({ code: 'leader_must_transfer' });
  renderPage();
  await userEvent.click(await screen.findByRole('tab', { name: 'Danger zone' }));
  await userEvent.click(screen.getByRole('button', { name: 'DELETE MY ACCOUNT' }));
  await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'DELETE' }));

  expect(await screen.findByRole('alert')).toHaveTextContent('Hand over your team first');
  expect(screen.getByRole('link', { name: 'OPEN MY TEAM' })).toHaveAttribute('href', '/teams/t7');
  expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  expect(signOut).not.toHaveBeenCalled();
});

it('saves the language for emails and switches the site to it', async () => {
  vi.mocked(getMe).mockResolvedValue(signedIn({ ...COMPLETE_USER, locale: 'en' }));
  vi.mocked(updateMe).mockResolvedValue(signedIn(COMPLETE_USER));
  renderPage();
  await userEvent.click(await screen.findByRole('tab', { name: 'Language' }));

  await userEvent.click(screen.getByRole('radio', { name: 'Български' }));

  expect(updateMe).toHaveBeenCalledWith({ locale: 'bg' });
  expect(i18n.language).toBe('bg');
  expect(await screen.findByText('Езикът е запазен.')).toBeInTheDocument();
});

it('keeps the site language when saving the language fails', async () => {
  vi.mocked(getMe).mockResolvedValue(signedIn({ ...COMPLETE_USER, locale: 'en' }));
  vi.mocked(updateMe).mockRejectedValue({ code: 'internal_error' });
  renderPage();
  await userEvent.click(await screen.findByRole('tab', { name: 'Language' }));

  await userEvent.click(screen.getByRole('radio', { name: 'Български' }));

  expect(await screen.findByText('Something went wrong on our side. Please try again in a moment.')).toBeInTheDocument();
  expect(i18n.language).toBe('en');
  expect(screen.getByRole('radio', { name: 'English' })).toBeChecked();
});
