import { expect, it } from 'vitest';
import i18n from './i18n.js';

it('starts in English for a visitor who hasn’t picked a language', () => {
  expect(i18n.language).toBe('en');
});
