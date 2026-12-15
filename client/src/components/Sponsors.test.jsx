import { fireEvent, render, screen } from '@testing-library/react';
import { beforeAll, expect, it, vi } from 'vitest';
import i18n from '../i18n/i18n.js';
import Sponsors from './Sponsors.jsx';

const content = {
  headlineSponsor: null,
  sponsors: [
    { name: 'Example Beta', tier: 'BETA', logo: null, url: 'https://beta.example.test' },
    { name: 'Example Gamma', tier: 'GAMMA', logo: null, url: null },
  ],
  partners: [
    { name: 'Example Partner', logo: 'https://partner.example.test/logo.png', url: 'https://partner.example.test' },
    { name: 'Example Plain Partner', logo: null, url: null },
  ],
};

vi.mock('../hooks/useEventContent.jsx', () => ({ useEventContent: () => content }));

// the marquee watches the screen, which jsdom lacks
beforeAll(() => {
  globalThis.IntersectionObserver = class { observe() {} disconnect() {} };
  return i18n.changeLanguage('en');
});

it('links a sponsor and a partner to their websites, once for the keyboard', () => {
  render(<Sponsors />);

  const beta = screen.getByRole('link', { name: 'Example Beta website' });
  expect(beta).toHaveAttribute('href', 'https://beta.example.test');
  expect(beta).toHaveAttribute('target', '_blank');
  expect(screen.getByRole('link', { name: 'Example Partner website' })).toHaveAttribute('href', 'https://partner.example.test');
  expect(screen.getAllByRole('link', { name: /Example/ })).toHaveLength(2);
  const copyLinks = document.querySelectorAll('[aria-hidden="true"] a');
  expect(copyLinks).toHaveLength(2);
  copyLinks.forEach((link) => {
    expect(link).toHaveAttribute('href');
    expect(link).toHaveAttribute('tabindex', '-1');
  });
});

it('shows a partner’s logo, and its name when there is none or the logo fails', () => {
  render(<Sponsors />);

  const logo = screen.getByRole('img', { name: 'Example Partner logo' });
  expect(screen.getAllByText('[Example Plain Partner]')).toHaveLength(2); // the strip draws everything twice
  fireEvent.error(logo);
  expect(screen.getAllByText('[Example Partner]')).toHaveLength(1); // the copy keeps its own, still loading logo
});
