import { afterEach, expect, it, vi } from 'vitest';
import { watchVisible } from './watchVisible.js';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it('reports on screen only in a visible tab, and nothing after the cleanup', () => {
  let report;
  const disconnect = vi.fn();
  vi.stubGlobal('IntersectionObserver', class {
    constructor(callback) { report = (isIntersecting) => callback([{ isIntersecting }]); }
    observe() {}
    disconnect = disconnect;
  });
  const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(false);
  const switchTab = (isHidden) => {
    hidden.mockReturnValue(isHidden);
    document.dispatchEvent(new Event('visibilitychange'));
  };
  const onChange = vi.fn();

  const stopWatching = watchVisible(document.body, onChange);
  expect(onChange).toHaveBeenLastCalledWith(false);
  report(true);
  expect(onChange).toHaveBeenLastCalledWith(true);
  switchTab(true);
  expect(onChange).toHaveBeenLastCalledWith(false);
  switchTab(false);
  expect(onChange).toHaveBeenLastCalledWith(true);
  report(false);
  expect(onChange).toHaveBeenLastCalledWith(false);

  stopWatching();
  onChange.mockClear();
  switchTab(false);
  expect(onChange).not.toHaveBeenCalled();
  expect(disconnect).toHaveBeenCalled();
});
