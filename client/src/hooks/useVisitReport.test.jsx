import { act, fireEvent, render, screen } from '@testing-library/react';
import { Link, MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { sendVisitReport } from '../api/hackathonApi.js';
import { useVisitReport } from './useVisitReport.js';

vi.mock('../api/hackathonApi.js', () => ({ sendVisitReport: vi.fn() }));

let visibility;

beforeEach(() => {
  vi.useFakeTimers();
  sendVisitReport.mockClear();
  visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible');
  // jsdom has no layout: the test says what is in the middle of the screen
  document.elementFromPoint = () => screen.queryByTestId('middle');
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  delete document.elementFromPoint;
  window.history.replaceState(null, '', '/');
});

function Site() {
  useVisitReport();
  return (
    <Routes>
      <Route path="/" element={<section data-section="hero"><p data-testid="middle">Hero</p><Link to="/teams">Teams</Link></section>} />
      <Route path="/teams" element={<Link to="/teams/7">Team</Link>} />
      <Route path="*" element={null} />
    </Routes>
  );
}

const visit = (path = '/') => render(<MemoryRouter initialEntries={[path]}><Site /></MemoryRouter>);
const wait = (ms) => act(() => vi.advanceTimersByTime(ms));
function show(state) {
  visibility.mockReturnValue(state);
  fireEvent(document, new Event('visibilitychange'));
}

it('reports after a few seconds, and the new seconds when the tab is hidden', () => {
  vi.spyOn(document, 'referrer', 'get').mockReturnValue('https://www.google.com/search?q=secret');
  window.history.replaceState(null, '', '/?utm_source=poster');
  visit();
  wait(5000);
  expect(sendVisitReport).toHaveBeenCalledExactlyOnceWith({
    utmSource: 'poster',
    referrer: 'www.google.com',
    hasInteracted: false,
    seconds: { hero: expect.any(Number) },
  });

  fireEvent.click(screen.getByRole('link', { name: 'Teams' }));
  wait(3000);
  fireEvent.click(screen.getByRole('link', { name: 'Team' }));
  wait(2000);
  show('hidden');
  expect(sendVisitReport).toHaveBeenLastCalledWith(
    expect.objectContaining({ utmSource: 'poster', hasInteracted: true, seconds: expect.objectContaining({ teamsPage: 3, teamPage: 2 }) }),
  );
});

it('reports someone who leaves at once', () => {
  visit();
  show('hidden');
  expect(sendVisitReport).toHaveBeenCalledExactlyOnceWith({ utmSource: null, referrer: null, hasInteracted: false, seconds: {} });
  show('hidden');
  expect(sendVisitReport).toHaveBeenCalledOnce(); // nothing new to tell
});

it('reports when the page is left without being hidden first', () => {
  visit();
  fireEvent(window, new Event('pagehide'));
  expect(sendVisitReport).toHaveBeenCalledOnce();
});

it('counts no time on a page that does not exist', () => {
  visit('/constructor');
  wait(5000);
  expect(sendVisitReport).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ seconds: {} }));
});

it('counts no time in a hidden tab or after a minute without a move', () => {
  visit();
  wait(5000);
  sendVisitReport.mockClear();

  show('hidden');
  wait(30_000);
  show('visible');
  fireEvent.scroll(window);
  wait(10 * 60_000);
  show('hidden');

  const counted = sendVisitReport.mock.calls.reduce((total, [{ seconds }]) => total + (seconds.hero ?? 0), 0);
  expect(counted).toBeGreaterThanOrEqual(59);
  expect(counted).toBeLessThanOrEqual(61);
});
