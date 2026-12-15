import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Link, MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { deleteMe, getMe, updateMe } from '../../api/hackathonApi.js';
import { ApiError } from '../../api/client.js';
import { SessionProvider, useSession } from '../../hooks/useSession.jsx';
import i18n from '../../i18n/i18n.js';
import { ToastProvider } from '../../ui/Toast.jsx';
import { decodeDoodle, DOODLE_CELLS, encodeDoodle } from '../../utils/doodle.js';
import AccountPage from '../AccountPage.jsx';

vi.mock('../../api/hackathonApi.js', () => ({ deleteMe: vi.fn(), getMe: vi.fn(), signOut: vi.fn(), updateMe: vi.fn() }));
vi.mock('../../hooks/useEventContent.jsx', () => ({ useEventContent: () => ({ termsVersion: '2026-12-15', refreshSettings: vi.fn() }) }));

const DRAFT_KEY = 'hacksofia-avatar-draft-u1';
const USER = {
  id: 'u1',
  email: 'ana@example.com',
  name: 'Ana Petrova',
  school: 'SMG',
  grade: '11',
  skills: ['frontend'],
  github: null,
  bio: null,
  avatar: null,
  tshirtSize: 'M',
  allergies: null,
  phone: '+359888123456',
  locale: 'en',
  isProfileComplete: true,
};
const BLANK = encodeDoodle(new Uint8Array(DOODLE_CELLS));
let saved; // the user the fake backend has

function renderAvatarTab() {
  const view = render(
    <SessionProvider>
      <MemoryRouter initialEntries={['/account']}>
        <ToastProvider>
          <Link to="/teams">Teams</Link>
          <RefreshSession />
          <Routes>
            <Route path="/account" element={<AccountPage />} />
            <Route path="/teams" element={<p>teams page</p>} />
          </Routes>
        </ToastProvider>
      </MemoryRouter>
    </SessionProvider>,
  );
  return { ...view, open: async () => userEvent.click(await screen.findByRole('tab', { name: 'Avatar' })) };
}

// Reads the session again, as saving the profile or the language does
function RefreshSession() {
  const { refresh } = useSession();
  return <button type="button" onClick={refresh}>refresh session</button>;
}

const board = () => screen.getByRole('img', { name: /Your avatar drawing/ });
const button = (name) => screen.getByRole('button', { name });

// A stroke from one cell to another; the board is 100 × 160 px here, so a cell is 2.5 px
function drawLine([x1, y1], [x2, y2]) {
  fireEvent.pointerDown(board(), { button: 0, pointerId: 1, clientX: x1, clientY: y1 });
  fireEvent.pointerMove(board(), { pointerId: 1, clientX: x2, clientY: y2 });
  fireEvent.pointerUp(board(), { pointerId: 1 });
}

beforeAll(() => i18n.changeLanguage('en'));

beforeEach(() => {
  localStorage.clear();
  saved = USER;
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 0, width: 100, height: 160 });
  vi.mocked(getMe).mockReset().mockImplementation(async () => ({ user: saved, team: null, joinRequests: [], invitations: [] }));
  vi.mocked(updateMe).mockReset().mockImplementation(async (fields) => {
    saved = { ...saved, ...fields };
    return { user: saved, team: null, joinRequests: [], invitations: [] };
  });
});

it('starts from the plain figure and saves a drawing with Save', async () => {
  const { open } = renderAvatarTab();
  await open();
  expect(screen.getByText('No avatar yet. Your team’s page shows the plain figure.')).toBeInTheDocument();
  expect(button('SAVE AVATAR')).toHaveAttribute('aria-disabled', 'true');

  await userEvent.click(button('CLEAR'));
  drawLine([1, 1], [11, 1]); // the top row, cells 0 to 4
  expect(screen.getByText(/Unsaved changes/)).toBeInTheDocument();
  expect(board()).toHaveAccessibleName(expect.stringContaining('5 dots drawn'));
  await userEvent.click(button('SAVE AVATAR'));

  const sent = vi.mocked(updateMe).mock.calls[0][0].avatar;
  expect([...decodeDoodle(sent).subarray(0, 6)]).toEqual([2, 2, 2, 2, 2, 0]);
  expect(await screen.findByText('Avatar saved.')).toBeInTheDocument();
  expect(screen.getByText('Saved. Your team’s page shows this drawing.')).toBeInTheDocument();
  expect(localStorage.getItem(DRAFT_KEY)).toBeNull();
});

it('keeps unsaved changes as a draft that comes back after a reload', async () => {
  const first = renderAvatarTab();
  await first.open();
  await userEvent.click(button('CLEAR'));
  expect(localStorage.getItem(DRAFT_KEY)).toBe(BLANK);
  first.unmount();

  const second = renderAvatarTab();
  await second.open();
  expect(screen.getByText('We kept your unsaved drawing')).toBeInTheDocument();
  expect(board()).toHaveAccessibleName(expect.stringContaining('0 dots drawn'));
  await userEvent.click(button('DISCARD CHANGES'));
  expect(board()).not.toHaveAccessibleName(expect.stringContaining('0 dots drawn'));
  expect(localStorage.getItem(DRAFT_KEY)).toBeNull();
});

it('undoes, redoes and saves from the keyboard', async () => {
  const { open } = renderAvatarTab();
  await open();
  await userEvent.click(button('CLEAR'));
  await userEvent.keyboard('{Control>}z{/Control}');
  expect(board()).not.toHaveAccessibleName(expect.stringContaining('0 dots drawn'));
  await userEvent.keyboard('{Control>}y{/Control}');
  expect(board()).toHaveAccessibleName(expect.stringContaining('0 dots drawn'));
  await userEvent.keyboard('{Control>}s{/Control}');
  expect(updateMe).toHaveBeenCalledWith({ avatar: BLANK });
});

it('finds the shortcuts by key position on a Cyrillic layout', async () => {
  const { open } = renderAvatarTab();
  await open();
  await userEvent.click(button('CLEAR'));
  fireEvent.keyDown(board(), { key: 'я', code: 'KeyZ', ctrlKey: true });
  expect(board()).not.toHaveAccessibleName(expect.stringContaining('0 dots drawn'));
});

it('shows the backend’s validation error and keeps the draft', async () => {
  vi.mocked(updateMe).mockRejectedValue(new ApiError(400, 'validation_failed', 'Invalid', { avatar: 'invalid' }));
  const { open } = renderAvatarTab();
  await open();
  await userEvent.click(button('CLEAR'));
  await userEvent.click(button('SAVE AVATAR'));

  expect(await screen.findByRole('alert')).toHaveTextContent('Some of the details are not valid');
  expect(screen.getByRole('alert')).toHaveTextContent('Drawing: This isn’t filled in correctly. Check it.');
  expect(localStorage.getItem(DRAFT_KEY)).toBe(BLANK);
});

it('removes a saved avatar after asking', async () => {
  saved = { ...USER, avatar: BLANK };
  const { open } = renderAvatarTab();
  await open();
  await userEvent.click(button('REMOVE AVATAR'));
  await userEvent.click(button('REMOVE'));

  expect(updateMe).toHaveBeenCalledWith({ avatar: null });
  expect(await screen.findByText('Avatar removed.')).toBeInTheDocument();
  expect(screen.getByText('No avatar yet. Your team’s page shows the plain figure.')).toBeInTheDocument();
});

it('asks before following a link with unsaved changes', async () => {
  const { open } = renderAvatarTab();
  await open();
  await userEvent.click(button('CLEAR'));

  await userEvent.click(screen.getByRole('link', { name: 'Teams' }));
  expect(screen.getByRole('alertdialog', { name: 'Leave without saving?' })).toBeInTheDocument();
  await userEvent.click(button('STAY'));
  expect(board()).toBeInTheDocument();

  await userEvent.click(screen.getByRole('link', { name: 'Teams' }));
  await userEvent.click(button('LEAVE'));
  expect(await screen.findByText('teams page')).toBeInTheDocument();
});

it('lets links through when nothing is unsaved', async () => {
  const { open } = renderAvatarTab();
  await open();
  await userEvent.click(screen.getByRole('link', { name: 'Teams' }));
  expect(await screen.findByText('teams page')).toBeInTheDocument();
});

it('keeps what is drawn while a save is in flight as unsaved changes', async () => {
  let finishSave;
  vi.mocked(updateMe).mockImplementation(
    (fields) =>
      new Promise((resolve) => {
        finishSave = () => {
          saved = { ...saved, ...fields };
          resolve({ user: saved, team: null, joinRequests: [], invitations: [] });
        };
      }),
  );
  const { open } = renderAvatarTab();
  await open();
  await userEvent.click(button('CLEAR'));
  drawLine([1, 1], [11, 1]); // 5 dots in row 0
  await userEvent.click(button('SAVE AVATAR'));
  drawLine([1, 6], [11, 6]); // 5 more in row 2, before the server answers
  await act(async () => finishSave());

  expect(await screen.findByText('Avatar saved.')).toBeInTheDocument();
  expect(decodeDoodle(saved.avatar).filter(Boolean)).toHaveLength(5);
  expect(board()).toHaveAccessibleName(expect.stringContaining('10 dots drawn'));
  expect(screen.getByText(/Unsaved changes/)).toBeInTheDocument();
  expect(decodeDoodle(localStorage.getItem(DRAFT_KEY)).filter(Boolean)).toHaveLength(10);
});

it('asks before saving "no avatar" reached with Undo after a save', async () => {
  const { open } = renderAvatarTab();
  await open();
  await userEvent.click(button('CLEAR'));
  await userEvent.click(button('SAVE AVATAR'));
  await screen.findByText('Avatar saved.');
  await userEvent.click(button('UNDO')); // back to the plain figure, which is no avatar
  expect(screen.getByText(/Unsaved changes/)).toBeInTheDocument();
  expect(localStorage.getItem(DRAFT_KEY)).toBe('none');

  await userEvent.click(button('SAVE AVATAR'));
  expect(screen.getByRole('alertdialog', { name: 'Remove your avatar?' })).toBeInTheDocument();
  expect(updateMe).toHaveBeenCalledTimes(1);
  await userEvent.click(button('REMOVE'));
  expect(updateMe).toHaveBeenLastCalledWith({ avatar: null });
  expect(await screen.findByText('Avatar removed.')).toBeInTheDocument();
});

it('takes an avatar cleared elsewhere instead of offering to save it back', async () => {
  saved = { ...USER, avatar: BLANK };
  const { open } = renderAvatarTab();
  await open();
  saved = { ...saved, avatar: null }; // an admin cleared it
  await userEvent.click(screen.getByRole('button', { name: 'refresh session' }));

  expect(await screen.findByText('No avatar yet. Your team’s page shows the plain figure.')).toBeInTheDocument();
  expect(button('SAVE AVATAR')).toHaveAttribute('aria-disabled', 'true');
  expect(localStorage.getItem(DRAFT_KEY)).toBeNull();
});

it('shows the drawing as saved when reading the session back fails', async () => {
  const { open } = renderAvatarTab();
  await open();
  await userEvent.click(button('CLEAR'));
  vi.mocked(getMe).mockResolvedValueOnce({ user: saved, team: null, joinRequests: [], invitations: [] }).mockRejectedValue(new Error('offline')); // the check, then the read after saving
  await userEvent.click(button('SAVE AVATAR'));

  expect(await screen.findByText('Avatar saved.')).toBeInTheDocument();
  expect(screen.getByText('Saved. Your team’s page shows this drawing.')).toBeInTheDocument();
  expect(localStorage.getItem(DRAFT_KEY)).toBeNull();
});

it('keeps the drawing when the tab is shown again', async () => {
  const { open } = renderAvatarTab();
  await open();
  await userEvent.click(button('CLEAR'));

  await act(async () => document.dispatchEvent(new Event('visibilitychange')));

  expect(board()).toHaveAccessibleName(expect.stringContaining('0 dots drawn'));
  expect(button('SAVE AVATAR')).not.toHaveAttribute('aria-disabled', 'true');
});

it('saves nothing when another tab switched accounts, and shows the account signed in now without the drawing', async () => {
  const { open } = renderAvatarTab();
  await open();
  await userEvent.click(button('CLEAR'));
  saved = { ...USER, id: 'u2', name: 'Boris Ivanov' }; // someone else signed in in another tab

  await userEvent.click(button('SAVE AVATAR'));

  expect(updateMe).not.toHaveBeenCalled();
  expect(await screen.findByText(/You signed in or out in another tab, so nothing was sent/)).toBeInTheDocument();
  expect(await screen.findByRole('heading', { name: /Boris Ivanov/ })).toBeInTheDocument();
  await open();
  expect(screen.getByText('No avatar yet. Your team’s page shows the plain figure.')).toBeInTheDocument();
});

it('forgets the draft when the account is deleted', async () => {
  const { open } = renderAvatarTab();
  await open();
  await userEvent.click(button('CLEAR'));
  await userEvent.click(screen.getByRole('tab', { name: 'Danger zone' }));
  await userEvent.click(button('DELETE MY ACCOUNT'));
  await userEvent.click(button('DELETE'));

  expect(deleteMe).toHaveBeenCalled();
  expect(localStorage.getItem(DRAFT_KEY)).toBeNull();
});
