import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { useEventContent } from '../hooks/useEventContent.jsx';
import { useSession } from '../hooks/useSession.jsx';
import i18n from '../i18n/i18n.js';
import HowItWorks from './HowItWorks.jsx';

vi.mock('../hooks/useEventContent.jsx', () => ({ useEventContent: vi.fn() }));
vi.mock('../hooks/useSession.jsx', () => ({ useSession: vi.fn() }));

beforeAll(() => i18n.changeLanguage('en'));
beforeEach(() => {
  vi.mocked(useSession).mockReturnValue({ user: null });
});

it.each([
  [{ isOpen: true }, 'SIGN UP →'],
  [{ isOpen: false }, 'SIGN IN'],
  [{ isOpen: false, isWaiting: true }, 'NOTIFY ME'],
])('labels the button for sign-ups %o', (signUp, label) => {
  vi.mocked(useEventContent).mockReturnValue({ signUp: { ...signUp, when: 'SOON' }, dates: 'TBA', venue: {} });
  render(<MemoryRouter><HowItWorks /></MemoryRouter>);

  expect(screen.getByRole('link', { name: label })).toHaveAttribute('href', '/#register');
});

it('offers no sign-up to someone who is signed in', () => {
  vi.mocked(useSession).mockReturnValue({ user: { id: 'u1' } });
  vi.mocked(useEventContent).mockReturnValue({ signUp: { isOpen: true, when: 'SOON' }, dates: 'TBA', venue: {} });
  render(<MemoryRouter><HowItWorks /></MemoryRouter>);

  expect(screen.queryByRole('link', { name: 'SIGN UP →' })).not.toBeInTheDocument();
});

it('keeps the sign-up button on the Bulgarian address', () => {
  vi.mocked(useEventContent).mockReturnValue({ signUp: { isOpen: true, when: 'SOON' }, dates: 'TBA', venue: {} });
  render(<MemoryRouter initialEntries={['/bg']}><HowItWorks /></MemoryRouter>);

  expect(screen.getByRole('link', { name: 'SIGN UP →' })).toHaveAttribute('href', '/bg#register');
});
