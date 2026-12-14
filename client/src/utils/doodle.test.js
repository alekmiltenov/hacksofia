import { expect, it } from 'vitest';
import { decodeDoodle, DOODLE_CELLS, encodeDoodle } from './doodle.js';

// The same values as the server's tests (server/src/routes/me-avatar.test.ts)
const bytes = Buffer.alloc(640, 0xfb);
const encoded = bytes.toString('base64url');
const avatar = `v1.${encoded}`;

function randomCells() {
  return Uint8Array.from({ length: DOODLE_CELLS }, () => Math.floor(Math.random() * 4));
}

it('gives back the same cells after a round trip', () => {
  const cells = randomCells();
  expect(decodeDoodle(encodeDoodle(cells))).toEqual(cells);
  expect(decodeDoodle(avatar)).not.toBeNull();
  expect(encodeDoodle(decodeDoodle(avatar))).toBe(avatar);
});

it('makes exactly the string the server stores: v1. and 854 base64url characters', () => {
  const cells = randomCells();
  const value = encodeDoodle(cells);
  expect(value).toHaveLength(857);
  expect(value).toMatch(/^v1\.[A-Za-z0-9_-]+$/);
  const packed = Buffer.from(value.slice(3), 'base64url');
  expect(packed).toHaveLength(640);
  expect(value).toBe(`v1.${packed.toString('base64url')}`);
});

it('packs four cells per byte, the first cell in the top bits', () => {
  const cells = new Uint8Array(DOODLE_CELLS);
  cells.set([3, 2, 1, 0, 1]); // 0b11100100, then 0b01000000
  const packed = Buffer.from(encodeDoodle(cells).slice(3), 'base64url');
  expect([...packed.subarray(0, 3)]).toEqual([0b11100100, 0b01000000, 0]);
  expect(encodeDoodle(new Uint8Array(DOODLE_CELLS))).toBe(`v1.${Buffer.alloc(640).toString('base64url')}`);
});

it.each([
  ['an empty string', ''],
  ['no prefix', encoded],
  ['another version', `v2.${encoded}`],
  ['no bytes', 'v1.'],
  ['639 bytes', `v1.${bytes.subarray(1).toString('base64url')}`],
  ['641 bytes', `v1.${Buffer.alloc(641).toString('base64url')}`],
  ['padding', `${avatar}==`],
  ['the base64 alphabet', `v1.${bytes.toString('base64').replace(/=+$/, '')}`],
  ['a skipped character', `v1. ${encoded}`],
  ['surrounding whitespace', `${avatar}\n`],
  ['nonzero unused bits', `${avatar.slice(0, -1)}x`],
  ['a number', 1],
  ['null', null],
  ['an array', [avatar]],
])('rejects a drawing with %s', (_shape, value) => {
  expect(decodeDoodle(value)).toBeNull();
});
