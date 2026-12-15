import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { getEventSettings, getSponsors, getTracks } from '../api/hackathonApi.js';
import { EventContentProvider } from '../hooks/useEventContent.jsx';
import i18n from '../i18n/i18n.js';
import ErrorBoundary from './ErrorBoundary.jsx';

vi.mock('../api/hackathonApi.js', () => ({ getEventSettings: vi.fn(), getSponsors: vi.fn(), getTracks: vi.fn() }));

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {}); // React logs the error it catches
  vi.mocked(getEventSettings).mockResolvedValue({});
  vi.mocked(getSponsors).mockResolvedValue([]);
  vi.mocked(getTracks).mockResolvedValue([]);
});
afterEach(async () => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  await i18n.changeLanguage('en');
});

function Broken() {
  throw new Error('unexpected answer');
}

it('replaces a page that throws while rendering with a message and a button that loads the page again', async () => {
  const reload = vi.fn();
  vi.stubGlobal('location', { reload });
  render(<ErrorBoundary><Broken /></ErrorBoundary>);

  expect(screen.getByRole('heading', { level: 1, name: 'Something went wrong' })).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'BACK HOME' })).toHaveAttribute('href', '/');
  await userEvent.click(screen.getByRole('button', { name: 'TRY AGAIN' }));

  expect(reload).toHaveBeenCalledTimes(1);
});

it('is in Bulgarian when the visitor chose Bulgarian', async () => {
  await i18n.changeLanguage('bg');
  render(<ErrorBoundary><Broken /></ErrorBoundary>);

  expect(screen.getByRole('heading', { name: 'Нещо се обърка' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'ОПИТАЙ ПАК' })).toBeInTheDocument();
});

it('also catches an answer of the settings with another shape, which breaks the providers themselves', async () => {
  vi.mocked(getSponsors).mockResolvedValue([{ name: 'No tier' }]);
  render(
    <ErrorBoundary>
      <EventContentProvider>
        <p>The site</p>
      </EventContentProvider>
    </ErrorBoundary>,
  );

  expect(await screen.findByRole('heading', { name: 'Something went wrong' })).toBeInTheDocument();
  expect(screen.queryByText('The site')).not.toBeInTheDocument();
});

it('shows the page when nothing throws', () => {
  render(<ErrorBoundary><p>The site</p></ErrorBoundary>);

  expect(screen.getByText('The site')).toBeInTheDocument();
});
