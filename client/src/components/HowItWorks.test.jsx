import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeAll, expect, it, vi } from 'vitest';
import { useEventContent } from '../hooks/useEventContent.jsx';
import i18n from '../i18n/i18n.js';
import HowItWorks from './HowItWorks.jsx';

vi.mock('../hooks/useEventContent.jsx', () => ({ useEventContent: vi.fn() }));

beforeAll(() => i18n.changeLanguage('en'));

it.each([
  [{ isOpen: true }, 'SIGN UP →'],
  [{ isOpen: false }, 'SIGN IN'],
  [{ isOpen: false, isWaiting: true }, 'NOTIFY ME'],
])('labels the button for sign-ups %o', (signUp, label) => {
  vi.mocked(useEventContent).mockReturnValue({ signUp: { ...signUp, when: 'SOON' }, dates: 'TBA', venue: {} });
  render(<MemoryRouter><HowItWorks /></MemoryRouter>);

  expect(screen.getByRole('link', { name: label })).toHaveAttribute('href', '/#register');
});
