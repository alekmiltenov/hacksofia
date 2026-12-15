import { expect, it } from 'vitest';
import { initials } from './seeded.js';

it.each([
  ['Ана Петрова', 'АП'],
  ['ана мария петрова', 'АМ'],
  ['Ана', 'А'],
  ['Ана 🎉', 'А🎉'],
  ['', ''],
])('takes the first character of the first two words of "%s"', (name, expected) => {
  expect(initials(name)).toBe(expected);
});
