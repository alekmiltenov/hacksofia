import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

it('says in both languages that the site needs JavaScript, for a browser without it', () => {
  const page = new DOMParser().parseFromString(readFileSync('index.html', 'utf8'), 'text/html');
  const message = page.body.querySelector('noscript').textContent;

  expect(message).toContain('needs JavaScript');
  expect(message).toContain('се нуждае от JavaScript');
});

it('is not for the translation of browsers, which breaks pages that React updates', () => {
  const page = new DOMParser().parseFromString(readFileSync('index.html', 'utf8'), 'text/html');
  expect(page.documentElement.getAttribute('translate')).toBe('no');
});
