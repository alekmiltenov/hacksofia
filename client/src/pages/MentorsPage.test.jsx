import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../api/client.js';
import { getEventSettings, getJudges, getMentors } from '../api/hackathonApi.js';
import i18n from '../i18n/i18n.js';
import { formatDate } from '../i18n/format.js';
import MentorsPage from './MentorsPage.jsx';

vi.mock('../api/hackathonApi.js', () => ({ getMentors: vi.fn(), getJudges: vi.fn(), getEventSettings: vi.fn() }));

const mentor = {
  id: 'm1',
  name: 'Мария Иванова',
  company: 'Acme',
  expertiseBg: 'Машинно обучение',
  expertiseEn: 'Machine learning',
  bioBg: 'Био на български',
  bioEn: null,
  contact: 'Discord: @maria, evenings',
  photoUrl: 'https://example.com/maria.jpg',
  maxTeams: 2,
  freeSpots: 2,
};
const fullMentor = { ...mentor, id: 'm2', name: 'Петър Петров', contact: null, photoUrl: null, freeSpots: 0 };
const judge = { id: 'j1', name: 'Елена Георгиева', company: 'Beta', bioBg: 'Съдия', bioEn: 'Judge', photoUrl: null };

function load({ mentors = [mentor, fullMentor], judges = [judge], opensAt = null } = {}) {
  getMentors.mockResolvedValue(mentors);
  getJudges.mockResolvedValue(judges);
  getEventSettings.mockResolvedValue({ mentorSelectionOpensAt: opensAt });
}

const DAY = 24 * 60 * 60 * 1000;
const cardOf = (name) => screen.getByRole('heading', { name }).closest('article');

describe('MentorsPage', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    return i18n.changeLanguage('bg');
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('lists the mentors with their details and free spots, then the judges', async () => {
    load();
    render(<MentorsPage />);

    await screen.findByRole('heading', { name: 'Мария Иванова' });
    const maria = within(cardOf('Мария Иванова'));
    expect(maria.getByText('Acme')).toBeInTheDocument();
    expect(maria.getByText('Машинно обучение')).toBeInTheDocument();
    expect(maria.getByText('Био на български')).toBeInTheDocument();
    expect(maria.getByText('Discord: @maria, evenings')).toBeInTheDocument();
    expect(maria.getByText(i18n.t('mentors.freeSpots', { count: 2 }))).toBeInTheDocument();
    const photo = maria.getByRole('img', { name: i18n.t('mentors.photo', { name: 'Мария Иванова' }) });
    expect(photo).toHaveAttribute('src', mentor.photoUrl);
    expect(photo).toHaveAttribute('loading', 'lazy'); // a long list must not download every photo at once

    const petar = within(cardOf('Петър Петров'));
    expect(petar.getByText(i18n.t('mentors.full'))).toBeInTheDocument();
    expect(petar.queryByText(i18n.t('mentors.contact'))).not.toBeInTheDocument();

    const judges = within(screen.getByRole('region', { name: i18n.t('mentors.judgesTitle') }));
    expect(judges.getByRole('heading', { name: 'Елена Георгиева' })).toBeInTheDocument();
    expect(judges.getByText('Съдия')).toBeInTheDocument();
  });

  it('uses English fields when they exist and falls back to Bulgarian', async () => {
    await act(() => i18n.changeLanguage('en'));
    load();
    render(<MentorsPage />);

    await screen.findByRole('heading', { name: 'Мария Иванова' });
    const maria = within(cardOf('Мария Иванова'));
    expect(maria.getByText('Machine learning')).not.toHaveAttribute('lang');
    expect(maria.getByText('Био на български')).toHaveAttribute('lang', 'bg'); // screen readers read it as Bulgarian
    expect(screen.getByText('Judge')).toBeInTheDocument();
  });

  it('shows initials when a photo does not load', async () => {
    load({ mentors: [mentor] });
    render(<MentorsPage />);

    const photo = await screen.findByRole('img', { name: i18n.t('mentors.photo', { name: 'Мария Иванова' }) });
    fireEvent.error(photo);
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
    expect(within(cardOf('Мария Иванова')).getByText('МИ')).toBeInTheDocument();
  });

  it('says the date mentor selection opens, or that it is not announced', async () => {
    const opensAt = '2099-02-01T10:00:00.000Z';
    load({ opensAt });
    const { unmount } = render(<MentorsPage />);
    const date = formatDate(opensAt, { dateStyle: 'long', timeStyle: 'short' });
    expect(await screen.findByText(i18n.t('mentors.selectionOpens', { date }))).toBeInTheDocument();
    unmount();

    load({ opensAt: null });
    render(<MentorsPage />);
    expect(await screen.findByText(i18n.t('mentors.selectionUnannounced'))).toBeInTheDocument();
  });

  it('says the leader picks on the team page once selection is open', async () => {
    load({ opensAt: '2020-01-01T00:00:00.000Z' });
    render(<MentorsPage />);
    expect(await screen.findByText(i18n.t('mentors.selectionOpen'))).toBeInTheDocument();
  });

  it('switches to the open message when the opening time passes while the page is open', async () => {
    // A cutoff past the browser's timer limit, so the page has to wait in more than one step
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    vi.setSystemTime(new Date('2027-01-01T00:00:00.000Z'));
    load({ opensAt: '2027-02-01T00:00:00.000Z' });
    render(<MentorsPage />);
    await act(() => vi.advanceTimersByTimeAsync(0));
    const date = formatDate('2027-02-01T00:00:00.000Z', { dateStyle: 'long', timeStyle: 'short' });
    expect(screen.getByText(i18n.t('mentors.selectionOpens', { date }))).toBeInTheDocument();

    await act(() => vi.advanceTimersByTimeAsync(25 * DAY));
    expect(screen.queryByText(i18n.t('mentors.selectionOpen'))).not.toBeInTheDocument();
    await act(() => vi.advanceTimersByTimeAsync(6 * DAY));
    expect(screen.getByText(i18n.t('mentors.selectionOpen'))).toBeInTheDocument();
  });

  it('shows the open message when the opening time passes between the render and its timer', async () => {
    const opensAt = '2027-02-01T00:00:00.000Z';
    const cutoff = new Date(opensAt).getTime();
    load({ opensAt });
    // The status renders a moment before the cutoff, and everything after that runs a moment past it
    let calls = 0;
    const clock = vi.spyOn(Date, 'now').mockImplementation(() => (calls++ === 0 ? cutoff - 1 : cutoff + 1));
    try {
      render(<MentorsPage />);
      expect(await screen.findByText(i18n.t('mentors.selectionOpen'))).toBeInTheDocument();
    } finally {
      clock.mockRestore();
    }
  });

  it('shows the loading line, then empty states for no mentors and no judges', async () => {
    load({ mentors: [], judges: [] });
    render(<MentorsPage />);
    expect(screen.getByText(i18n.t('mentors.loading'))).toBeInTheDocument();
    expect(await screen.findByText(i18n.t('mentors.noMentors'))).toBeInTheDocument();
    expect(screen.getByText(i18n.t('mentors.noJudges'))).toBeInTheDocument();
  });

  it('announces a failed load and loads again on retry', async () => {
    const user = userEvent.setup();
    load();
    getJudges.mockRejectedValueOnce(new ApiError(500, 'internal_error', 'boom'));
    render(<MentorsPage />);

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(i18n.t('mentors.loadFailed'));
    expect(alert).toHaveTextContent(i18n.t('errors.internal_error'));

    await user.click(within(alert).getByRole('button', { name: i18n.t('common.retry') }));
    expect(await screen.findByRole('heading', { name: 'Елена Георгиева' })).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});
