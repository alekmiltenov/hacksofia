import { readFileSync } from 'node:fs';
import { render } from '@testing-library/react';
import { expect, it } from 'vitest';
import Avatar from '../components/Avatar.jsx';

// Vitest doesn't apply imported stylesheets, so add the two that meet on a teammate card, in page order.
it("keeps the teammate avatar's own centring", () => {
  const style = document.head.appendChild(document.createElement('style'));
  style.textContent = ['src/components/Avatar.css', 'src/pages/BadgePage.css'].map((path) => readFileSync(path, 'utf8')).join('\n');
  const { container } = render(
    <div className="badge-page__mate">
      <Avatar name="Georgi Dimitrov" />
      <span>Georgi Dimitrov</span>
    </div>,
  );
  const [avatar, text] = container.querySelectorAll('span');

  expect(getComputedStyle(avatar).display).toBe('grid'); // inline-grid, blockified inside the flex card
  expect(getComputedStyle(text).flexDirection).toBe('column');
});
