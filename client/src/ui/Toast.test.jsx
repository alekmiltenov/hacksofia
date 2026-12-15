import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import Dialog from './Dialog.jsx';
import { ToastProvider, useToast } from './Toast.jsx';

function SaveButton({ tone = 'success' }) {
  const showToast = useToast();
  return <button type="button" onClick={() => showToast('Profile saved', { tone })}>Save</button>;
}

function DialogThatSaves() {
  const showToast = useToast();
  return (
    <Dialog open onClose={() => {}} title="Rename team">
      <button type="button" onClick={() => showToast('Name taken', { tone: 'error' })}>Save</button>
    </Dialog>
  );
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

  it('shows the same message once, also when it comes again', async () => {
    renderWithToasts('error');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(screen.getAllByText('Profile saved')).toHaveLength(1);
  });

  it('goes away by itself after a few seconds', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    renderWithToasts();
    await user.click(screen.getByRole('button', { name: 'Save' }));
    act(() => vi.advanceTimersByTime(6000));
    expect(screen.queryByText('Profile saved')).not.toBeInTheDocument();
  });

  it('waits while the mouse is over it, then gets the full time again', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    renderWithToasts();
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await user.hover(screen.getByText('Profile saved'));
    act(() => vi.advanceTimersByTime(60000));
    expect(screen.getByText('Profile saved')).toBeInTheDocument();
    await user.unhover(screen.getByText('Profile saved'));
    act(() => vi.advanceTimersByTime(5000));
    expect(screen.getByText('Profile saved')).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(1000));
    expect(screen.queryByText('Profile saved')).not.toBeInTheDocument();
  });

  it('never removes the Dismiss button while it has keyboard focus', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    renderWithToasts();
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await user.tab(); // Save → Dismiss
    expect(screen.getByRole('button', { name: 'Dismiss' })).toHaveFocus();
    act(() => vi.advanceTimersByTime(60000));
    expect(screen.getByRole('button', { name: 'Dismiss' })).toHaveFocus();
    await user.tab({ shift: true });
    act(() => vi.advanceTimersByTime(6000));
    expect(screen.queryByText('Profile saved')).not.toBeInTheDocument();
  });

  it('waits while the window is in the background', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    renderWithToasts();
    await user.click(screen.getByRole('button', { name: 'Save' }));
    fireEvent.blur(window);
    act(() => vi.advanceTimersByTime(60000));
    expect(screen.getByText('Profile saved')).toBeInTheDocument();
    fireEvent.focus(window);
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

  it('stays announced and dismissible while a dialog makes the page inert', async () => {
    const { container } = render(<ToastProvider><DialogThatSaves /></ToastProvider>);
    expect(container).toHaveAttribute('inert');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    const region = document.querySelector('[aria-live="polite"]');
    expect(region).toHaveTextContent('Name taken');
    expect(region.closest('[inert]')).toBeNull();
    await userEvent.click(within(region).getByRole('button', { name: 'Dismiss' }));
    expect(region).toBeEmptyDOMElement();
  });

  it('explains the mistake when used outside a provider', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {}); // React logs the thrown error
    expect(() => render(<SaveButton />)).toThrow('ToastProvider');
  });
});
