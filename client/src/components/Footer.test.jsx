import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import Footer from './Footer.jsx';

vi.mock('./Faq.jsx', () => ({ default: () => null }));
vi.mock('./Logo/Logo.jsx', () => ({ default: () => null }));
vi.mock('../hooks/useEventContent.jsx', () => ({ useEventContent: () => ({ venue: { full: 'Example venue' } }) }));

it('links the privacy policy and the event rules', () => {
  render(<MemoryRouter><Footer /></MemoryRouter>);

  expect(screen.getByRole('link', { name: 'Privacy policy' })).toHaveAttribute('href', '/privacy');
  expect(screen.getByRole('link', { name: 'Event rules' })).toHaveAttribute('href', '/rules');
});
