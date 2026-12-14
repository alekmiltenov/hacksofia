import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider, useToast } from './Toast.jsx';

function SaveButton({ tone = 'success' }) {
  const showToast = useToast();
  return <button type="button" onClick={() => showToast('Profile saved', { tone })}>Save</button>;
}

function renderWithToasts(tone) {
  return render(<ToastProvider><SaveButton tone={tone} /></ToastProvider>);
}

describe('Toast', () => {
  afterEach(() => vi.useRealTimers());

  it('shows the message inside a polite live region that was there before it', async () => {
    renderWithToasts();
    const region = document.querySelector('[aria-live="polite"]');
    expect(region).toBeEmptyDOMElement();
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(region).toHaveTextContent('Profile saved');
  });

  it('goes away by itself after a few seconds', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    renderWithToasts();
    await user.click(screen.getByRole('button', { name: 'Save' }));
    act(() => vi.advanceTimersByTime(6000));
    expect(screen.queryByText('Profile saved')).not.toBeInTheDocument();
  });

  it('keeps an error until it is dismissed', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    renderWithToasts('error');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    act(() => vi.advanceTimersByTime(60000));
    expect(screen.getByText('Profile saved')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Dismiss' }));
    expect(screen.queryByText('Profile saved')).not.toBeInTheDocument();
  });

  it('explains the mistake when used outside a provider', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {}); // React logs the thrown error
    expect(() => render(<SaveButton />)).toThrow('ToastProvider');
  });
});
