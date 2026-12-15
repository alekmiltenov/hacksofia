import { render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import i18n from '../i18n/i18n.js';
import ErrorState from './ErrorState.jsx';

it('can be the whole page: the title as its <h1>, with another way out than retrying', () => {
  render(<ErrorState title="Couldn’t load" titleAs="h1" action={<a href="/">Home</a>} />);

  expect(screen.getByRole('heading', { level: 1, name: 'Couldn’t load' })).toBeTruthy();
  expect(screen.getByRole('link', { name: 'Home' })).toBeTruthy();
});

it('offers retry instead of the action when it can retry', () => {
  render(<ErrorState title="Couldn’t load" onRetry={() => {}} action={<a href="/">Home</a>} />);

  expect(screen.getByRole('button', { name: 'TRY AGAIN' })).toBeTruthy();
  expect(screen.queryByRole('link')).toBeNull();
});

afterEach(() => i18n.changeLanguage('en'));

it('says its retry in the page language', async () => {
  await i18n.changeLanguage('bg');
  render(<ErrorState title="Не се зареди" onRetry={() => {}} />);

  expect(screen.getByRole('button', { name: 'ОПИТАЙ ПАК' })).toBeTruthy();
});
