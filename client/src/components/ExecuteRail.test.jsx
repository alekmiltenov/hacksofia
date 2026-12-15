import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import i18n from '../i18n/i18n.js';
import ExecuteRail from './ExecuteRail.jsx';

beforeAll(() => i18n.changeLanguage('en'));
beforeEach(() => {
  // jsdom has no layout: a 400 px rail with a 100 px knob, so the knob travels 290 px
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(400);
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(100);
  vi.spyOn(Element.prototype, 'setPointerCapture').mockImplementation(() => {}); // the test's pointer isn't a real one
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
  vi.stubGlobal('IntersectionObserver', class {
    constructor(callback) { this.callback = callback; }
    observe() { this.callback([{ isIntersecting: true }]); }
    disconnect() {}
  });
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const knobAt = (rail) => parseFloat(rail.style.getPropertyValue('--x'));

it('goes back to the start after a failed send, ready for another slide', async () => {
  const onSlideComplete = vi.fn();
  const { container, rerender } = render(<ExecuteRail armed booting={false} onSlideComplete={onSlideComplete} />);
  const rail = container.querySelector('.rail');
  const knob = screen.getByRole('button');

  fireEvent.pointerDown(knob, { clientX: 0 });
  fireEvent.pointerMove(knob, { clientX: 300 });
  fireEvent.pointerUp(knob, { clientX: 300 });
  await waitFor(() => expect(onSlideComplete).toHaveBeenCalledTimes(1));
  expect(knobAt(rail)).toBe(290);

  rerender(<ExecuteRail armed={false} booting onSlideComplete={onSlideComplete} />); // sending
  rerender(<ExecuteRail armed booting={false} onSlideComplete={onSlideComplete} />); // it failed

  await waitFor(() => expect(knobAt(rail)).toBe(0));
  fireEvent.pointerDown(knob, { clientX: 0 });
  fireEvent.pointerMove(knob, { clientX: 300 });
  fireEvent.pointerUp(knob, { clientX: 300 });
  await waitFor(() => expect(onSlideComplete).toHaveBeenCalledTimes(2));
});

it('stays at the end while the send is running', async () => {
  const onSlideComplete = vi.fn();
  const { container, rerender } = render(<ExecuteRail armed booting={false} onSlideComplete={onSlideComplete} />);
  const knob = screen.getByRole('button');
  fireEvent.pointerDown(knob, { clientX: 0 });
  fireEvent.pointerMove(knob, { clientX: 300 });
  fireEvent.pointerUp(knob, { clientX: 300 });
  await waitFor(() => expect(onSlideComplete).toHaveBeenCalled());

  rerender(<ExecuteRail armed={false} booting onSlideComplete={onSlideComplete} />);
  await new Promise((resolve) => setTimeout(resolve, 100));

  expect(knobAt(container.querySelector('.rail'))).toBe(290);
});
