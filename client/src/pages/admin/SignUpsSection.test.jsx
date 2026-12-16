import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { emailWaitingPeople, getAdminSettings, getWaitingCount, updateAdminSettings } from '../../api/adminApi.js';
import { useEventContent } from '../../hooks/useEventContent.jsx';
import i18n from '../../i18n/i18n.js';
import { ToastProvider } from '../../ui/Toast.jsx';
import SignUpsSection from './SignUpsSection.jsx';

vi.mock('../../api/adminApi.js', () => ({
  emailWaitingPeople: vi.fn(),
  getAdminSettings: vi.fn(),
  getWaitingCount: vi.fn(),
  updateAdminSettings: vi.fn(),
}));
vi.mock('../../hooks/useEventContent.jsx', () => ({ useEventContent: vi.fn() }));

const refreshSettings = vi.fn();

beforeAll(() => i18n.changeLanguage('en'));

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(useEventContent).mockReturnValue({ refreshSettings });
  vi.mocked(updateAdminSettings).mockResolvedValue({});
});

async function renderSection({ signUpsOpen, registrationDeadline = null, count = 0 }) {
  vi.mocked(getAdminSettings).mockResolvedValue({ signUpsOpen, registrationDeadline });
  vi.mocked(getWaitingCount).mockResolvedValue(count);
  render(<ToastProvider><SignUpsSection /></ToastProvider>);
  await screen.findByText(/waiting for sign-ups to open/);
}

const button = (name) => screen.getByRole('button', { name });

async function pressAndConfirm(name) {
  await userEvent.click(button(name));
  await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name }));
}

it.each([
  [true, 'CLOSE SIGN-UPS', false, 'Sign-ups switched off.'],
  [false, 'OPEN SIGN-UPS', true, 'Sign-ups switched on.'],
])('switches sign-ups after a confirmation (open now: %s)', async (signUpsOpen, name, sent, done) => {
  await renderSection({ signUpsOpen });

  await userEvent.click(button(name));
  expect(updateAdminSettings).not.toHaveBeenCalled();
  await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name }));

  expect(updateAdminSettings).toHaveBeenCalledExactlyOnceWith({ signUpsOpen: sent });
  expect(await screen.findByText(done)).toBeInTheDocument();
  expect(refreshSettings).toHaveBeenCalledOnce();
  expect(getAdminSettings).toHaveBeenCalledTimes(2);
});

it('emails the people waiting once sign-ups are open', async () => {
  vi.mocked(emailWaitingPeople).mockResolvedValue(12);
  await renderSection({ signUpsOpen: true, count: 12 });
  expect(screen.getByText('12 people are waiting for sign-ups to open.')).toBeInTheDocument();

  vi.mocked(getWaitingCount).mockResolvedValue(0);
  await pressAndConfirm('EMAIL THE PEOPLE WAITING');

  expect(emailWaitingPeople).toHaveBeenCalledOnce();
  expect(await screen.findByText('12 emails sent.')).toBeInTheDocument();
  expect(updateAdminSettings).not.toHaveBeenCalled();
  await waitFor(() => expect(button('CLOSE SIGN-UPS')).toHaveFocus());
  expect(screen.queryByRole('button', { name: 'EMAIL THE PEOPLE WAITING' })).not.toBeInTheDocument();
});

it('gives focus back to the email button when the dialog is cancelled', async () => {
  await renderSection({ signUpsOpen: true, count: 2 });

  await userEvent.click(button('EMAIL THE PEOPLE WAITING'));
  await userEvent.keyboard('{Escape}');

  expect(button('EMAIL THE PEOPLE WAITING')).toHaveFocus();
});

it('shows why the emails failed and counts again', async () => {
  vi.mocked(emailWaitingPeople).mockRejectedValue({ code: 'email_delivery_failed' });
  await renderSection({ signUpsOpen: true, count: 2 });

  await pressAndConfirm('EMAIL THE PEOPLE WAITING');

  expect(await screen.findByText('We couldn’t send the email. Please try again in a moment.')).toBeInTheDocument();
  expect(getWaitingCount).toHaveBeenCalledTimes(2);
});

it.each([
  [{ signUpsOpen: false }, /Sign-ups are closed/],
  [{ signUpsOpen: true, registrationDeadline: '2020-01-01T00:00:00.000Z' }, /The registration deadline has passed/],
])('emails nobody while they cannot sign up (%o)', async (settings, text) => {
  await renderSection({ ...settings, count: 1 });
  expect(screen.getByText(text)).toBeInTheDocument();
  expect(button('EMAIL THE PEOPLE WAITING')).toBeDisabled();
});

it('has no email button when nobody is waiting', async () => {
  await renderSection({ signUpsOpen: true });
  expect(screen.queryByRole('button', { name: 'EMAIL THE PEOPLE WAITING' })).not.toBeInTheDocument();
});

it('explains a failed load', async () => {
  vi.mocked(getAdminSettings).mockRejectedValue({ code: 'internal_error' });
  vi.mocked(getWaitingCount).mockResolvedValue(0);
  render(<ToastProvider><SignUpsSection /></ToastProvider>);
  expect(await screen.findByText('We couldn’t load the sign-up status')).toBeInTheDocument();
});
