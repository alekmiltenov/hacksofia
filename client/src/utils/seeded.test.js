import { expect, it } from 'vitest';
import { initials } from './seeded.js';

it.each([
  ['ана мария петрова', 'АМ'],
  ['Ана  Петрова', 'АП'],
  ['Вики 😀 Петрова', 'ВП'],
  ['🇧🇬 Ана', 'А'],
  ['𝓐𝓷𝓪', '𝓐'], // each of these letters is two units long
  ['', ''],
])('gives "%s" the initials "%s"', (name, expected) => {
  expect(initials(name)).toBe(expected);
});
