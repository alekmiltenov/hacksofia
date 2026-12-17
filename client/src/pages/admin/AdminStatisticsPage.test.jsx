import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { getStatistics } from '../../api/adminApi.js';
import i18n from '../../i18n/i18n.js';
import AdminStatisticsPage from './AdminStatisticsPage.jsx';
import { formatSeconds } from './statisticsFormat.js';

vi.mock('../../api/adminApi.js', async (importOriginal) => ({ ...(await importOriginal()), getStatistics: vi.fn() }));

const STATISTICS = {
  visitors: 120,
  interacted: 80,
  sawSignUp: 40,
  signUps: 12,
  onPhone: 90,
  averageSeconds: 130,
  days: [
    { day: '2026-12-16', visitors: 4, signUps: 0 },
    { day: '2026-12-17', visitors: 10, signUps: 1 },
    { day: '2026-12-18', visitors: 0, signUps: 0 },
  ],
  sources: [
    { source: 'Google', group: 'search', visitors: 50, signUps: 5 },
    { source: 'direct', group: 'direct', visitors: 30, signUps: 2 },
  ],
  places: [
    { country: 'BG', city: 'Sofia', visitors: 50 },
    { country: null, city: null, visitors: 3 },
  ],
  sections: [{ section: 'hero', visitors: 100, averageSeconds: 45 }],
};

beforeAll(() => i18n.changeLanguage('en'));
afterEach(() => i18n.changeLanguage('en'));
beforeEach(() => vi.mocked(getStatistics).mockReset().mockResolvedValue(STATISTICS));

it('shows the counts, the time on site and the lists, asking for 30 days at first', async () => {
  render(<AdminStatisticsPage />);

  expect(await screen.findByText('2 min 10 s')).toBeInTheDocument();
  expect(getStatistics).toHaveBeenCalledWith(30);
  const sources = screen.getByRole('region', { name: 'Where they come from' });
  expect(within(sources).getByText('Google')).toBeInTheDocument();
  expect(within(sources).getByText('Direct')).toBeInTheDocument();
  expect(within(sources).getByText('Search engine · 5 signed up')).toBeInTheDocument();
  const places = screen.getByRole('region', { name: 'Where they are' });
  expect(within(places).getByText('Bulgaria, Sofia')).toBeInTheDocument();
  expect(within(places).getByText('Unknown')).toBeInTheDocument();
  const sections = screen.getByRole('region', { name: 'What they read' });
  expect(within(sections).getByText('Top of the home page')).toBeInTheDocument();
  expect(within(sections).getByText('45 s')).toBeInTheDocument();
});

it('loads the other periods', async () => {
  render(<AdminStatisticsPage />);
  await screen.findByText('2 min 10 s');

  await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Period' }), '90');

  expect(getStatistics).toHaveBeenLastCalledWith(90);
});

it('moves between days with the arrow keys, and gives screen readers the days as a table', async () => {
  const user = userEvent.setup();
  render(<AdminStatisticsPage />);
  const chart = await screen.findByRole('group', { name: /Visitors per day/ });
  expect(screen.getByText('Busiest day, 17 Dec: 10 visitors')).toBeInTheDocument();

  chart.focus();
  await user.keyboard('{ArrowLeft}');
  expect(screen.getByText('16 Dec: 4 visitors, 0 signed up')).toBeInTheDocument();
  await user.keyboard('{End}');
  expect(screen.getByText('18 Dec: 0 visitors, 0 signed up')).toBeInTheDocument();

  const table = screen.getByRole('table', { name: 'Visitors per day' });
  expect(within(table).getAllByRole('row')).toHaveLength(1 + STATISTICS.days.length);
});

it('shows the failure and tries again', async () => {
  vi.mocked(getStatistics).mockRejectedValueOnce(new Error('offline'));
  render(<AdminStatisticsPage />);

  await userEvent.click(await screen.findByRole('button', { name: 'TRY AGAIN' }));

  expect(await screen.findByText('2 min 10 s')).toBeInTheDocument();
});

it.each([
  [45, 'en', '45 s'],
  [60, 'en', '1 min'],
  [130, 'en', '2 min 10 s'],
  [45, 'bg', '45 сек'],
  [130, 'bg', '2 мин 10 сек'],
])('writes %i seconds in %s as "%s"', async (seconds, language, text) => {
  await i18n.changeLanguage(language);

  expect(formatSeconds(seconds)).toBe(text);
});

it('names the country in Bulgarian', async () => {
  await i18n.changeLanguage('bg');
  render(<AdminStatisticsPage />);

  expect(await screen.findByText('България, Sofia')).toBeInTheDocument();
});
