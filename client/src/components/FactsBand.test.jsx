import { act, render, screen } from '@testing-library/react';
import { beforeAll, expect, it, vi } from 'vitest';
import i18n from '../i18n/i18n.js';
import FactsBand from './FactsBand.jsx';

vi.mock('../hooks/useEventContent.jsx', () => ({
  useEventContent: () => ({ theme: 'ГРАДЪТ НА БЪДЕЩЕТО И УСТОЙЧИВОСТТА', venue: { name: 'Capital Fort', address: 'Sofia' } }),
}));
vi.mock('./EventInfo/WhereMap.jsx', () => ({ default: () => <p>the map</p> })); // draws on a canvas, which jsdom lacks

// jsdom's observers never report. This one lets a test say the page was scrolled to the facts.
const observers = [];
function scrollToFacts() {
  act(() => observers.forEach((observer) => observer.callback([{ isIntersecting: true }])));
}

beforeAll(() => {
  i18n.changeLanguage('bg'); // its words are the long ones
  globalThis.IntersectionObserver = class {
    constructor(callback) { this.callback = callback; observers.push(this); }
    observe() {}
    disconnect() {}
  };
});

// jsdom has no layout: this checks the number the stylesheets size long words by
it('tells the styles how long the longest word is', () => {
  render(<FactsBand />);

  const letters = (text) => screen.getByLabelText(text).style.getPropertyValue('--letters');
  expect(letters('ГРАДЪТ НА БЪДЕЩЕТО И УСТОЙЧИВОСТТА')).toBe('13');
  expect(letters('48 ЧАСА')).toBe('4');
  expect(screen.getByText('СКОРО').style.getPropertyValue('--letters')).toBe('5');
});

it('shows where the event is at once and loads the map only when it is scrolled to', async () => {
  render(<FactsBand />);

  expect(screen.getByText('CAPITAL FORT')).toBeInTheDocument();
  expect(screen.queryByText('the map')).not.toBeInTheDocument();

  scrollToFacts();

  expect(await screen.findByText('the map')).toBeInTheDocument();
});

it('keeps the page and the map’s place when the map can’t load', async () => {
  vi.resetModules(); // the tests above have already loaded the map
  vi.doMock('./EventInfo/WhereMap.jsx', () => {
    throw new Error('gone after a deploy');
  });
  const { default: FactsBandWithoutMap } = await import('./FactsBand.jsx');
  const { container } = render(<FactsBandWithoutMap />);
  scrollToFacts();
  await act(() => vi.dynamicImportSettled());

  expect(screen.getByText('THEME')).toBeInTheDocument();
  expect(container.querySelector('.where__map')).toBeEmptyDOMElement();
});
