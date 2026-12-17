import { fireEvent, render, screen, within } from '@testing-library/react';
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
    { source: 'ChatGPT', group: 'ai', visitors: 12, signUps: 1 },
    { source: 'Bing', group: 'search', visitors: 10, signUps: 0 },
  ],
  places: [
    { country: 'BG', city: 'Sofia', visitors: 50 },
    { country: null, city: null, visitors: 3 },
  ],
  sections: [{ section: 'hero', visitors: 100, averageSeconds: 45 }],
};

beforeAll(() => i18n.changeLanguage('en'));
afterEach(() => i18n.changeLanguage('en'));
beforeEach(() => {
  vi.mocked(getStatistics).mockReset().mockResolvedValue(STATISTICS);
});

it('shows the counts, the time on site and the lists, asking for 30 days at first', async () => {
  render(<AdminStatisticsPage />);

  expect(await screen.findByText('2 min 10 s')).toBeInTheDocument();
  expect(getStatistics).toHaveBeenCalledWith(30);
  const sources = screen.getByRole('region', { name: 'Where they come from' });
  expect(within(sources).getByText('Google')).toBeInTheDocument();
  expect(within(sources).getByText('Direct')).toBeInTheDocument();
  expect(within(sources).getByText('5 signed up')).toBeInTheDocument();
  expect(screen.getByText('67% of visitors')).toBeInTheDocument(); // pressed something
  const groups = within(screen.getByRole('region', { name: 'How they find us' })).getAllByRole('listitem');
  expect(groups.map((row) => row.textContent)).toEqual([
    'Search engines6050% of visitors',
    'AI assistants1210% of visitors',
    'Social networks00% of visitors',
    'Direct: typed or bookmarked3025% of visitors',
    'Other sites and our own links00% of visitors',
  ]);
  const places = screen.getByRole('region', { name: 'Where they are' });
  expect(within(places).getByText('Bulgaria, Sofia')).toBeInTheDocument();
  expect(within(places).getByText('Unknown')).toBeInTheDocument();
  const sections = screen.getByRole('region', { name: 'What they read' });
  expect(within(sections).getByText('Top of the home page')).toBeInTheDocument();
  expect(within(sections).getByText('45 s')).toBeInTheDocument();
});

it('shows the first 10 rows of a long list, and the rest on request', async () => {
  const places = Array.from({ length: 12 }, (_, i) => ({ country: 'BG', city: `City ${i + 1}`, visitors: 12 - i }));
  vi.mocked(getStatistics).mockResolvedValue({ ...STATISTICS, places });
  render(<AdminStatisticsPage />);
  const list = within(await screen.findByRole('region', { name: 'Where they are' }));
  expect(list.getAllByRole('listitem')).toHaveLength(10);

  await userEvent.click(list.getByRole('button', { name: 'SHOW ALL 12' }));

  expect(list.getAllByRole('listitem')).toHaveLength(12);
  expect(list.queryByRole('button')).not.toBeInTheDocument();
});

it('says so when nobody has visited yet', async () => {
  vi.mocked(getStatistics).mockResolvedValue({ ...STATISTICS, visitors: 0 });
  render(<AdminStatisticsPage />);

  expect(await screen.findByText('No visits yet')).toBeInTheDocument();
  expect(screen.queryByText('Visitors per day')).not.toBeInTheDocument();
});

it('loads the other periods', async () => {
  render(<AdminStatisticsPage />);
  await screen.findByText('2 min 10 s');

  vi.mocked(getStatistics).mockReturnValue(new Promise(() => {}));
  await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Period' }), '90');

  expect(getStatistics).toHaveBeenLastCalledWith(90);
  expect(screen.queryByText('2 min 10 s')).not.toBeInTheDocument(); // not the 30 days' number, while the 90 days load
});

it('shows the day picked with the arrow keys or the pointer, and gives screen readers the days as a table', async () => {
  const user = userEvent.setup();
  render(<AdminStatisticsPage />);
  const chart = await screen.findByRole('group', { name: /Visitors per day/ });
  expect(screen.getByText('Busiest day, 17 Dec: 10 visitors')).toBeInTheDocument();

  chart.focus();
  await user.keyboard('{ArrowLeft}');
  expect(screen.getByText('16 Dec: 4 visitors, 0 signed up')).toBeInTheDocument();
  await user.keyboard('{End}');
  expect(screen.getByText('18 Dec: 0 visitors, 0 signed up')).toBeInTheDocument();

  chart.getBoundingClientRect = () => ({ left: 100, width: 300 });
  fireEvent.pointerMove(chart, { clientX: 250 });
  expect(screen.getByText('17 Dec: 10 visitors, 1 signed up')).toBeInTheDocument();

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
