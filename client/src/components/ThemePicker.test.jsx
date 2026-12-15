import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it } from 'vitest';
import { ThemeProvider } from '../hooks/useTheme.jsx';
import i18n from '../i18n/i18n.js';
import ThemePicker from './ThemePicker.jsx';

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
