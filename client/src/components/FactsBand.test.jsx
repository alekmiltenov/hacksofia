import { render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import FactsBand from './FactsBand.jsx';

vi.mock('../hooks/useEventContent.jsx', () => ({ useEventContent: () => ({ theme: 'ГРАДЪТ НА БЪДЕЩЕТО И УСТОЙЧИВОСТТА' }) }));
vi.mock('./EventInfo/WhereMap.jsx', () => ({ default: () => null })); // draws on a canvas, which jsdom lacks

// jsdom has no layout: this checks the number the stylesheets size long words by
it('tells the styles how long the longest word is', () => {
  render(<FactsBand />);

  const letters = (text) => screen.getByLabelText(text).style.getPropertyValue('--letters');
  expect(letters('ГРАДЪТ НА БЪДЕЩЕТО И УСТОЙЧИВОСТТА')).toBe('13');
  expect(letters('48 ЧАСА')).toBe('4');
  expect(screen.getByText('СКОРО').style.getPropertyValue('--letters')).toBe('5');
});
