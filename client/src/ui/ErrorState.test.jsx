import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import ErrorState from './ErrorState.jsx';

it('can be the whole page: the title as its <h1>, with another way out than retrying', () => {
  render(<ErrorState title="Couldn’t load" titleAs="h1" action={<a href="/">Home</a>} />);

  expect(screen.getByRole('heading', { level: 1, name: 'Couldn’t load' })).toBeTruthy();
  expect(screen.getByRole('link', { name: 'Home' })).toBeTruthy();
});

it('offers retry instead of the action when it can retry', () => {
  render(<ErrorState title="Couldn’t load" onRetry={() => {}} action={<a href="/">Home</a>} />);

  expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
  expect(screen.queryByRole('link')).toBeNull();
});
