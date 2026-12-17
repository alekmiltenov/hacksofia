import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { afterEach, expect, it } from 'vitest';
import i18n from '../i18n/i18n.js';
import LanguageSwitch from './LanguageSwitch.jsx';

const Address = () => {
  const { pathname, search, hash } = useLocation();
  return <p data-testid="address">{pathname + search + hash}</p>;
};

function renderAt(address) {
  render(<MemoryRouter initialEntries={[address]}><LanguageSwitch /><Address /></MemoryRouter>);
}

afterEach(() => i18n.changeLanguage('en'));

it.each([
  ['/#register', 'BG', '/bg#register', 'bg'],
  ['/?signInError=x#register', 'BG', '/bg?signInError=x#register', 'bg'],
  ['/bg#register', 'EN', '/#register', 'en'],
])('on the home page, %s: %s changes the address to %s and keeps the rest', async (address, button, expected, language) => {
  renderAt(address);
  await userEvent.click(screen.getByRole('button', { name: button }));

  expect(screen.getByTestId('address')).toHaveTextContent(expected);
  expect(i18n.language).toBe(language);
});

it('on another page, only changes the language', async () => {
  renderAt('/mentors');
  await userEvent.click(screen.getByRole('button', { name: 'BG' }));

  expect(screen.getByTestId('address')).toHaveTextContent(/^\/mentors$/);
  expect(i18n.language).toBe('bg');
});
