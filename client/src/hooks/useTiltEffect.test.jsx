import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useTiltEffect } from './useTiltEffect.js';

// The wall of the team page only exists once the team has loaded
function LateWall({ isLoaded }) {
  const wallRef = useTiltEffect();
  return isLoaded ? <div ref={wallRef} data-testid="wall" /> : <p>loading</p>;
}

const stubMotion = (prefersReduced) => vi.stubGlobal('matchMedia', (query) => ({ matches: query.includes('reduce') && prefersReduced }));

// On screen from the start, so only the wish for less motion can keep the wall still
beforeEach(() => {
  vi.stubGlobal('IntersectionObserver', class {
    constructor(callback) { this.callback = callback; }
    observe() { this.callback([{ isIntersecting: true }]); }
    disconnect() {}
  });
});
afterEach(() => vi.unstubAllGlobals());

it('follows the mouse over an element that appears after the first render', async () => {
  stubMotion(false);
  const { rerender } = render(<LateWall isLoaded={false} />);
  rerender(<LateWall isLoaded />);

  fireEvent.pointerMove(screen.getByTestId('wall'));

  await vi.waitFor(() => expect(screen.getByTestId('wall')).toHaveClass('is-tilting'));
});

it('stays still for someone who prefers reduced motion', async () => {
  stubMotion(true);
  render(<LateWall isLoaded />);

  fireEvent.pointerMove(screen.getByTestId('wall'));
  await new Promise((resolve) => setTimeout(resolve, 50));

  expect(screen.getByTestId('wall')).not.toHaveClass('is-tilting');
});
