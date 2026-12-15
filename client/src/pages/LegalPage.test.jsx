import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import { EVENT } from '../config.js';
import i18n from '../i18n/i18n.js';
import LegalPage from './LegalPage.jsx';

afterEach(() => i18n.changeLanguage('en'));

async function renderPage(kind, language) {
  await i18n.changeLanguage(language);
  render(<MemoryRouter><LegalPage kind={kind} /></MemoryRouter>);
}

it.each([
  ['privacy', 'en', 'Privacy policy', /still writing/],
  ['rules', 'en', 'Event rules', /still writing/],
  ['privacy', 'bg', 'Политика за пове\u00adрител\u00adност', /Още пишем/],
  ['rules', 'bg', 'Правила на събитието', /Още пишем/],
])('shows the %s page in %s with a way to ask questions', async (kind, language, title, text) => {
  await renderPage(kind, language);

  expect(await screen.findByText(text)).toBeInTheDocument();
  expect(screen.getByRole('heading', { level: 1, name: title })).toBeInTheDocument();
  expect(screen.getByRole('link', { name: EVENT.contactEmail })).toHaveAttribute('href', `mailto:${EVENT.contactEmail}`);
});

it('asks for a reload when the text can no longer be downloaded after a deploy', async () => {
  vi.doMock('./legal/RulesEn.jsx', () => {
    throw new Error('Failed to fetch dynamically imported module');
  });
  vi.resetModules();
  const { default: FreshLegalPage } = await import('./LegalPage.jsx');
  await i18n.changeLanguage('en');
  render(<MemoryRouter><FreshLegalPage kind="rules" /></MemoryRouter>);

  expect(await screen.findByRole('alert')).toHaveTextContent('Couldn’t load this text');
  expect(screen.getByRole('button', { name: 'TRY AGAIN' })).toBeInTheDocument();
  vi.doUnmock('./legal/RulesEn.jsx');
});
