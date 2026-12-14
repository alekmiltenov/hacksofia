import { describe, expect, it, vi } from 'vitest';
import { decodeDoodle, DOODLE_CELLS, DOODLE_COLUMNS, doodleMask, encodeDoodle, MAX_MASKS } from './doodle.js';
import { HEAD_BOX } from './figure.js';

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

describe('doodleMask', () => {
  // One large dot in the middle of the head and one low in the body
  const cells = new Uint8Array(DOODLE_CELLS);
  cells[14 * DOODLE_COLUMNS + 20] = 3;
  cells[60 * DOODLE_COLUMNS + 20] = 1;
  const drawn = encodeDoodle(cells);

  it('gives a CSS image of the dots, built once and reused', () => {
    const mask = doodleMask(drawn);
    expect(mask).toMatch(/^url\("data:image\/svg\+xml,/);
    expect(decodeURIComponent(mask)).toContain(`viewBox='0 0 100 160'`);
    expect(decodeURIComponent(mask).match(/M/g)).toHaveLength(2);
    expect(doodleMask(drawn)).toBe(mask);
  });

  it('keeps only the dots inside the crop', () => {
    const head = decodeURIComponent(doodleMask(drawn, HEAD_BOX));
    expect(head).toContain(`viewBox='${HEAD_BOX}'`);
    expect(head.match(/M/g)).toHaveLength(1);
  });

  it('is null without a doodle, for an invalid one, and when nothing is drawn in the crop', () => {
    expect(doodleMask(null)).toBeNull();
    expect(doodleMask(`${avatar}==`)).toBeNull();
    expect(doodleMask(encodeDoodle(new Uint8Array(DOODLE_CELLS)))).toBeNull();
    const bodyOnly = new Uint8Array(DOODLE_CELLS);
    bodyOnly[60 * DOODLE_COLUMNS + 20] = 2;
    expect(doodleMask(encodeDoodle(bodyOnly), HEAD_BOX)).toBeNull();
  });

  it('is null for anything but a string', () => {
    expect(doodleMask(42)).toBeNull();
    expect(doodleMask({ toString: () => drawn })).toBeNull();
  });

  it('keeps at most MAX_MASKS masks, dropping the least recently used, and never an invalid avatar', () => {
    // Each build ends in one encodeURIComponent call, so counting those counts builds
    const builds = vi.spyOn(globalThis, 'encodeURIComponent');
    // Wider and wider crops: cache keys no other test made, that always contain the dots
    const crop = (n) => `0 0 ${101 + n} 160`;
    for (let n = 0; n < MAX_MASKS; n += 1) doodleMask(drawn, crop(n));
    expect(builds).toHaveBeenCalledTimes(MAX_MASKS);

    doodleMask('v1.broken');
    doodleMask(`${avatar}==`);
    doodleMask(drawn, crop(0)); // still cached: the invalid ones took no place
    doodleMask(drawn, crop(MAX_MASKS)); // full: drops crop(1), now the least recently used
    expect(builds).toHaveBeenCalledTimes(MAX_MASKS + 1);

    doodleMask(drawn, crop(0));
    expect(builds).toHaveBeenCalledTimes(MAX_MASKS + 1);
    doodleMask(drawn, crop(1));
    expect(builds).toHaveBeenCalledTimes(MAX_MASKS + 2);
    builds.mockRestore();
  });
});
