import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeAll, expect, it, vi } from 'vitest';
import { getSponsors } from '../api/hackathonApi.js';
import { EventContentProvider } from '../hooks/useEventContent.jsx';
import i18n from '../i18n/i18n.js';
import Sponsors from './Sponsors.jsx';

vi.mock('../api/hackathonApi.js', () => ({
  getEventSettings: () => Promise.resolve({}),
  getSponsors: vi.fn(),
  getTracks: () => Promise.resolve([]),
}));

const SPONSORS = [
  { name: 'Example Beta', tier: 'beta', logoUrl: null, websiteUrl: 'https://beta.example.test' },
  { name: 'Example Gamma', tier: 'gamma', logoUrl: null, websiteUrl: null },
  { name: 'Example Partner', tier: 'partner', logoUrl: 'https://partner.example.test/logo.png', websiteUrl: 'https://partner.example.test' },
  { name: 'Example Plain Partner', tier: 'partner', logoUrl: null, websiteUrl: null },
];

async function renderSponsors(answer) {
  vi.mocked(getSponsors).mockReturnValue(answer);
  render(<EventContentProvider><Sponsors /></EventContentProvider>);
  await act(async () => {}); // the answers arrive
}

beforeAll(() => i18n.changeLanguage('en'));

it('links a sponsor and a partner to their websites, once for the keyboard', async () => {
  await renderSponsors(Promise.resolve(SPONSORS));

  const beta = screen.getByRole('link', { name: 'Example Beta website' });
  expect(beta).toHaveAttribute('href', 'https://beta.example.test');
  expect(beta).toHaveAttribute('target', '_blank');
  expect(screen.getByRole('link', { name: 'Example Partner website' })).toHaveAttribute('href', 'https://partner.example.test');
  expect(screen.getAllByRole('link', { name: /Example/ })).toHaveLength(2);
  const copyLinks = document.querySelectorAll('[aria-hidden="true"] a');
  expect(copyLinks).toHaveLength(2);
  copyLinks.forEach((link) => {
    expect(link).toHaveAttribute('href');
    expect(link).toHaveAttribute('tabindex', '-1');
  });
  expect(screen.queryByText('THIS SPOT IS OPEN')).not.toBeInTheDocument();
});

it('shows a partner’s logo, and its name when there is none or the logo fails', async () => {
  await renderSponsors(Promise.resolve(SPONSORS));

  const logo = screen.getByRole('img', { name: 'Example Partner logo' });
  expect(logo).toHaveAttribute('loading', 'lazy');
  expect(screen.getAllByText('[Example Plain Partner]')).toHaveLength(2); // the strip draws everything twice
  fireEvent.error(logo);
  expect(screen.getAllByText('[Example Partner]')).toHaveLength(1); // the copy keeps its own, still loading logo
});

it('invites a sponsor while there are none', async () => {
  await renderSponsors(Promise.resolve([]));

  expect(screen.getByText('THIS SPOT IS OPEN')).toBeInTheDocument();
  expect(screen.getByText('YOUR LOGO HERE')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'BECOME A SPONSOR →' })).toHaveAttribute('href', expect.stringMatching(/^mailto:/));
});

it.each([
  ['while the sponsors load', () => new Promise(() => {})],
  ['when they could not be loaded', () => Promise.reject(new Error('offline'))],
])('shows nothing %s', async (_, getAnswer) => {
  await renderSponsors(getAnswer());

  expect(screen.queryByRole('region')).not.toBeInTheDocument();
});
