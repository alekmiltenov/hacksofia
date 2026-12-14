import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { forgetAfterSignIn, rememberAfterSignIn, takeAfterSignIn } from './afterSignIn.js';

const STORAGE_KEY = 'hacksofia-after-sign-in';

beforeEach(() => vi.useFakeTimers({ toFake: ['Date'] }));

afterEach(() => {
  vi.useRealTimers();
  localStorage.clear();
});

it('gives the path back once', () => {
  rememberAfterSignIn('/join/tok-1');
  expect(takeAfterSignIn()).toBe('/join/tok-1');
  expect(takeAfterSignIn()).toBeNull();
});

it('keeps the path for an hour, then forgets it', () => {
  rememberAfterSignIn('/join/tok-1');
  vi.advanceTimersByTime(59 * 60 * 1000);
  expect(takeAfterSignIn()).toBe('/join/tok-1');

  rememberAfterSignIn('/join/tok-2');
  vi.advanceTimersByTime(60 * 60 * 1000);
  expect(takeAfterSignIn()).toBeNull();
  expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
});

it('forgets a value it can’t read', () => {
  localStorage.setItem(STORAGE_KEY, '{not json');
  expect(takeAfterSignIn()).toBeNull();
  expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
});

it('forgets the path on request (sign-out)', () => {
  rememberAfterSignIn('/join/tok-1');
  forgetAfterSignIn();
  expect(takeAfterSignIn()).toBeNull();
});
