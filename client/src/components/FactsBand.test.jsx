import { act, render, screen } from '@testing-library/react';
import { beforeAll, expect, it, vi } from 'vitest';
import i18n from '../i18n/i18n.js';
import FactsBand from './FactsBand.jsx';

vi.mock('../hooks/useEventContent.jsx', () => ({ useEventContent: () => ({ theme: 'ГРАДЪТ НА БЪДЕЩЕТО И УСТОЙЧИВОСТТА' }) }));
vi.mock('./EventInfo/WhereMap.jsx', () => ({ default: () => null })); // draws on a canvas, which jsdom lacks

beforeAll(() => i18n.changeLanguage('bg')); // its words are the long ones

// jsdom has no layout: this checks the number the stylesheets size long words by
it('tells the styles how long the longest word is', () => {
  render(<FactsBand />);

  const letters = (text) => screen.getByLabelText(text).style.getPropertyValue('--letters');
  expect(letters('ГРАДЪТ НА БЪДЕЩЕТО И УСТОЙЧИВОСТТА')).toBe('13');
  expect(letters('48 ЧАСА')).toBe('4');
  expect(screen.getByText('СКОРО').style.getPropertyValue('--letters')).toBe('5');
});

it('keeps the page when the map can’t load', async () => {
  vi.resetModules(); // the test above has already loaded the map
  vi.doMock('./EventInfo/WhereMap.jsx', () => {
    throw new Error('gone after a deploy');
  });
  const { default: FactsBandWithoutMap } = await import('./FactsBand.jsx');
  render(<FactsBandWithoutMap />);
  await act(() => vi.dynamicImportSettled());

  expect(screen.getByText('THEME')).toBeInTheDocument();
});
