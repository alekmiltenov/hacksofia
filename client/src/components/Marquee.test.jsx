import { render } from '@testing-library/react';
import { beforeAll, expect, it } from 'vitest';
import Marquee from './Marquee.jsx';

beforeAll(() => {
  globalThis.IntersectionObserver = class { observe() {} disconnect() {} };
});

// An inline `animation` shorthand sets play-state: running and wins over the stylesheet's pause on hover and focus.
it('sets only the speed and direction inline, so the stylesheet can pause it', () => {
  const { container } = render(<Marquee seconds={44} reverse>x</Marquee>);

  const { style } = container.firstChild.firstChild;
  expect(style.animation).toBe('');
  expect(style.animationDuration).toBe('44s');
  expect(style.animationDirection).toBe('reverse');
});
