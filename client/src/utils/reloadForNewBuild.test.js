import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { reloadForNewBuild } from './reloadForNewBuild.js';

const reload = vi.fn();

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.stubGlobal('location', { reload });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  sessionStorage.clear();
  reload.mockClear();
});

it('reloads once when a file stays missing, and again after the next deploy', () => {
  reloadForNewBuild();
  reloadForNewBuild();
  expect(reload).toHaveBeenCalledTimes(1);

  vi.advanceTimersByTime(60 * 1000);
  reloadForNewBuild();
  expect(reload).toHaveBeenCalledTimes(2);
});
