import { readFileSync } from 'node:fs';
import { render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import ErrorState from './ErrorState.jsx';

afterEach(() => {
  delete document.documentElement.dataset.mix;
});

// Vitest doesn't apply imported stylesheets, so add the one under test.
it('keeps the error mark visible on a light area in the black & white themes', () => {
  const style = document.head.appendChild(document.createElement('style'));
  style.textContent = readFileSync('src/ui/EmptyState.css', 'utf8');
  document.documentElement.dataset.mix = 'pure';
  render(
    <div className="ink-block" style={{ '--black': 'rgb(1, 2, 3)', '--danger': 'rgb(4, 5, 6)' }}>
      <ErrorState title="Couldn’t load" />
    </div>,
  );

  // --danger is --white in these themes, which is the page itself here
  expect(getComputedStyle(screen.getByRole('alert')).borderColor).toBe('rgb(1, 2, 3)');
  style.remove();
});
