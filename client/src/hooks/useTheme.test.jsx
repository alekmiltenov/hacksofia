import { render, screen } from '@testing-library/react';
import { beforeEach, expect, it } from 'vitest';
import { THEMES } from '../config.js';
import { ThemeProvider, useTheme } from './useTheme.jsx';

const STORAGE_KEY = 'hacksofia-colour-theme';

function Probe() {
  return <p>{useTheme().theme.name}</p>;
}

function renderWithStored(theme) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(theme));
  render(<ThemeProvider><Probe /></ThemeProvider>);
}

beforeEach(() => localStorage.clear());

it('keeps a saved theme that still exists', () => {
  renderWithStored({ name: 'Custom', style: 'gradient', colors: ['#12ABEF', '#EF4A12'] });
  expect(screen.getByText('Custom')).toBeInTheDocument();
});

it('falls back to the default theme when the saved one has a style that was removed', () => {
  renderWithStored({ name: 'Old two-colour', style: 'duo', colors: ['#F5C518', '#FF5A1F'] });
  expect(screen.getByText(THEMES[0].name)).toBeInTheDocument();
});
