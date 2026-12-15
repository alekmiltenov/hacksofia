import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getMe, signOut } from '../api/hackathonApi.js';
import { SessionProvider, useSession } from './useSession.jsx';

vi.mock('../api/hackathonApi.js', () => ({ getMe: vi.fn(), signOut: vi.fn() }));

const SIGNED_OUT = { user: null, team: null, joinRequests: [], invitations: [] };
const ANA = { ...SIGNED_OUT, user: { id: 'u1', name: 'Ana', email: 'ana@example.com', isProfileComplete: true } };

function Probe() {
  const session = useSession();
  if (session.isLoading) return <p>loading</p>;
  return (
    <>
      <p>{session.user ? `signed in as ${session.user.email}` : 'signed out'}</p>
      {session.team && <p>in {session.team.name}</p>}
      {session.error && <p>error {session.error.code}</p>}
      <button type="button" onClick={session.refresh}>refresh</button>
      <button type="button" onClick={session.signOut}>sign out</button>
      <button type="button" onClick={session.forgetTeam}>forget team</button>
    </>
  );
}

beforeEach(() => {
  vi.mocked(getMe).mockReset();
  vi.mocked(signOut).mockReset().mockResolvedValue(undefined);
});

it('loads who is signed in once and shares it', async () => {
  vi.mocked(getMe).mockResolvedValue(ANA);
  render(<SessionProvider><Probe /></SessionProvider>);

  expect(screen.getByText('loading')).toBeInTheDocument();
  expect(await screen.findByText('signed in as ana@example.com')).toBeInTheDocument();
  expect(getMe).toHaveBeenCalledTimes(1);
});

it('reads again on refresh, so a new sign-in shows up', async () => {
  vi.mocked(getMe).mockResolvedValueOnce(SIGNED_OUT).mockResolvedValueOnce(ANA);
  render(<SessionProvider><Probe /></SessionProvider>);
  await screen.findByText('signed out');

  await userEvent.click(screen.getByRole('button', { name: 'refresh' }));

  expect(await screen.findByText('signed in as ana@example.com')).toBeInTheDocument();
});

it('signs out on the server, then reads the session again', async () => {
  vi.mocked(getMe).mockResolvedValueOnce(ANA).mockResolvedValueOnce(SIGNED_OUT);
  render(<SessionProvider><Probe /></SessionProvider>);
  await screen.findByText('signed in as ana@example.com');

  await userEvent.click(screen.getByRole('button', { name: 'sign out' }));

  expect(signOut).toHaveBeenCalledTimes(1);
  expect(await screen.findByText('signed out')).toBeInTheDocument();
});

it('treats a failed read as signed out and keeps the error', async () => {
  vi.mocked(getMe).mockRejectedValue({ code: 'internal_error' });
  render(<SessionProvider><Probe /></SessionProvider>);

  expect(await screen.findByText('signed out')).toBeInTheDocument();
  expect(screen.getByText('error internal_error')).toBeInTheDocument();
});

it('keeps the last known user when a later read fails', async () => {
  vi.mocked(getMe).mockResolvedValueOnce(ANA).mockRejectedValueOnce({ code: 'internal_error' });
  render(<SessionProvider><Probe /></SessionProvider>);
  await screen.findByText('signed in as ana@example.com');

  await act(() => userEvent.click(screen.getByRole('button', { name: 'refresh' })));

  expect(screen.getByText('signed in as ana@example.com')).toBeInTheDocument();
  expect(screen.getByText('error internal_error')).toBeInTheDocument();
});

describe('reads that finish out of order', () => {
  const BO = { ...SIGNED_OUT, user: { id: 'u2', name: 'Bo', email: 'bo@example.com', isProfileComplete: true } };
  const comeBack = () => act(async () => document.dispatchEvent(new Event('visibilitychange')));
  const answerLater = () => {
    const answer = {};
    vi.mocked(getMe).mockReturnValueOnce(new Promise((resolve, reject) => Object.assign(answer, { resolve, reject })));
    return answer;
  };

  it('drops an answer that arrives after signing out', async () => {
    vi.mocked(getMe).mockResolvedValueOnce(ANA);
    render(<SessionProvider><Probe /></SessionProvider>);
    await screen.findByText('signed in as ana@example.com');
    const late = answerLater();
    await comeBack();
    vi.mocked(getMe).mockResolvedValueOnce(SIGNED_OUT);

    await userEvent.click(screen.getByRole('button', { name: 'sign out' }));
    await act(async () => late.resolve(ANA));

    expect(screen.getByText('signed out')).toBeInTheDocument();
  });

  it('drops an answer from before the team was deleted', async () => {
    const inTeam = { ...ANA, team: { id: 't1', name: 'Rakia' } };
    vi.mocked(getMe).mockResolvedValueOnce(inTeam);
    render(<SessionProvider><Probe /></SessionProvider>);
    await screen.findByText('in Rakia');
    const late = answerLater();
    await comeBack();

    await userEvent.click(screen.getByRole('button', { name: 'forget team' }));
    await act(async () => late.resolve(inTeam));

    expect(screen.queryByText('in Rakia')).not.toBeInTheDocument();
  });

  it('keeps the newer answer when an older one arrives later', async () => {
    vi.mocked(getMe).mockResolvedValueOnce(ANA);
    render(<SessionProvider><Probe /></SessionProvider>);
    await screen.findByText('signed in as ana@example.com');
    const late = answerLater();
    await comeBack();
    vi.mocked(getMe).mockResolvedValueOnce(BO);
    await userEvent.click(screen.getByRole('button', { name: 'refresh' }));
    await screen.findByText('signed in as bo@example.com');

    await act(async () => late.resolve(ANA));

    expect(screen.getByText('signed in as bo@example.com')).toBeInTheDocument();
  });

  it('shows no error for an older read that fails after a newer one answered', async () => {
    vi.mocked(getMe).mockResolvedValueOnce(ANA);
    render(<SessionProvider><Probe /></SessionProvider>);
    await screen.findByText('signed in as ana@example.com');
    const late = answerLater();
    await userEvent.click(screen.getByRole('button', { name: 'refresh' }));
    vi.mocked(getMe).mockResolvedValueOnce(BO);
    await userEvent.click(screen.getByRole('button', { name: 'refresh' }));
    await screen.findByText('signed in as bo@example.com');

    await act(async () => late.reject({ code: 'internal_error' }));

    expect(screen.queryByText(/^error/)).not.toBeInTheDocument();
  });

  it('uses an older answer that arrives after a newer read failed', async () => {
    vi.mocked(getMe).mockResolvedValueOnce(SIGNED_OUT);
    render(<SessionProvider><Probe /></SessionProvider>);
    await screen.findByText('signed out');
    const late = answerLater();
    await userEvent.click(screen.getByRole('button', { name: 'refresh' }));
    vi.mocked(getMe).mockRejectedValueOnce({ code: 'internal_error' });
    await userEvent.click(screen.getByRole('button', { name: 'refresh' }));
    await screen.findByText('error internal_error');

    await act(async () => late.resolve(ANA));

    expect(screen.getByText('signed in as ana@example.com')).toBeInTheDocument();
    expect(screen.queryByText(/^error/)).not.toBeInTheDocument();
  });

  it('stops loading when the first read fails after a quiet one failed too', async () => {
    const first = answerLater();
    render(<SessionProvider><Probe /></SessionProvider>);
    vi.mocked(getMe).mockRejectedValueOnce({ code: 'internal_error' });
    await comeBack();

    await act(async () => first.reject({ code: 'internal_error' }));

    expect(screen.getByText('signed out')).toBeInTheDocument();
  });
});

describe('coming back to the tab', () => {
  const comeBack = () => act(async () => document.dispatchEvent(new Event('visibilitychange')));

  it('reads the session again, so what happened meanwhile shows', async () => {
    vi.mocked(getMe).mockResolvedValueOnce(SIGNED_OUT).mockResolvedValueOnce(ANA);
    render(<SessionProvider><Probe /></SessionProvider>);
    await screen.findByText('signed out');

    await comeBack();

    expect(await screen.findByText('signed in as ana@example.com')).toBeInTheDocument();
  });

  it('keeps what is shown, without an error, when the read fails', async () => {
    vi.mocked(getMe).mockResolvedValueOnce(ANA).mockRejectedValueOnce({ code: 'internal_error' });
    render(<SessionProvider><Probe /></SessionProvider>);
    await screen.findByText('signed in as ana@example.com');

    await comeBack();

    expect(getMe).toHaveBeenCalledTimes(2);
    expect(screen.getByText('signed in as ana@example.com')).toBeInTheDocument();
    expect(screen.queryByText(/^error/)).not.toBeInTheDocument();
  });

  it('does nothing while the tab is hidden', async () => {
    vi.mocked(getMe).mockResolvedValue(ANA);
    render(<SessionProvider><Probe /></SessionProvider>);
    await screen.findByText('signed in as ana@example.com');
    const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');

    await comeBack();

    visibility.mockRestore();
    expect(getMe).toHaveBeenCalledTimes(1);
  });
});
