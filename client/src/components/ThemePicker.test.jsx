import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, it } from 'vitest';
import { ThemeProvider } from '../hooks/useTheme.jsx';
import i18n from '../i18n/i18n.js';
import ThemePicker from './ThemePicker.jsx';

beforeEach(() => localStorage.clear());

async function openPicker() {
  const { unmount } = render(<ThemeProvider><ThemePicker /></ThemeProvider>);
  await userEvent.click(screen.getByRole('button', { name: 'COLOUR' }));
  return unmount;
}

it('starts in the white theme and saves a theme only once another one is picked', async () => {
  const unmount = await openPicker();
  expect(screen.getByRole('button', { name: 'Pure white' })).toHaveAttribute('aria-pressed', 'true');
  expect(localStorage).toHaveLength(0);

  await userEvent.click(screen.getByRole('button', { name: 'Yellow' }));
  unmount();
  await openPicker();
  expect(screen.getByRole('button', { name: 'Yellow' })).toHaveAttribute('aria-pressed', 'true');

  await userEvent.click(screen.getByRole('button', { name: 'Pure white' }));
  expect(localStorage).toHaveLength(0);
});

it('ignores the yellow that an older version saved for everyone', async () => {
  localStorage.setItem('hacksofia-theme', JSON.stringify({ name: 'Yellow', style: 'solid', colors: ['#F5C518'] }));
  await openPicker();
  expect(screen.getByRole('button', { name: 'Pure white' })).toHaveAttribute('aria-pressed', 'true');
});

it('closes the colour panel with Escape and gives focus back to its button', async () => {
  render(<ThemeProvider><ThemePicker /></ThemeProvider>);
  const toggle = screen.getByRole('button', { name: i18n.t('themePicker.toggle') });
  await userEvent.click(toggle);
  const panel = screen.getByRole('group', { name: i18n.t('themePicker.label') });
  await userEvent.tab({ shift: true }); // the panel sits above its button
  expect(panel).toContainElement(document.activeElement);

  await userEvent.keyboard('{Escape}');

  expect(screen.queryByRole('group', { name: i18n.t('themePicker.label') })).not.toBeInTheDocument();
  expect(toggle).toHaveAttribute('aria-expanded', 'false');
  expect(toggle).toHaveFocus();
});

it('turns a custom theme into a gradient as soon as a second colour is picked', async () => {
  await openPicker();
  fireEvent.change(screen.getByLabelText('Colour 2'), { target: { value: '#00ff00' } });

  expect(screen.getByLabelText('Colour 2')).toHaveValue('#00ff00');
  expect(JSON.parse(localStorage.getItem('hacksofia-colour-theme'))).toMatchObject({ style: 'gradient', colors: [expect.any(String), '#00ff00'] });
});
