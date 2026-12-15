import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

let useTurnstile;
let turnstile;

// The script loads once per page, so each test gets a fresh copy of the hook's module
beforeEach(async () => {
  vi.resetModules();
  delete window.turnstile;
  ({ useTurnstile } = await import('./useTurnstile.js'));
  let options;
  turnstile = {
    render: vi.fn((container, widgetOptions) => {
      options = widgetOptions;
      return 'widget';
    }),
    reset: vi.fn(),
    execute: vi.fn(() => options.callback('fresh-token')),
    remove: vi.fn(),
  };
});

afterEach(() => {
  document.head.querySelectorAll('script').forEach((script) => script.remove());
});

const scripts = () => document.head.querySelectorAll('script');
const startHook = () => renderHook(() => useTurnstile({ enabled: true, language: 'en' }));

function finishLoad(script) {
  window.turnstile = turnstile;
  act(() => script.onload());
}

it('waits for a script that is still loading instead of failing', async () => {
  const { result } = startHook();
  const token = result.current.getToken();

  finishLoad(scripts()[0]);

  await expect(token).resolves.toBe('fresh-token');
  expect(turnstile.render).toHaveBeenCalledTimes(1);
});

it('loads the script again on the next try after a failed load', async () => {
  const { result } = startHook();
  act(() => scripts()[0].onerror());
  expect(scripts()).toHaveLength(0);

  const token = result.current.getToken();
  expect(scripts()).toHaveLength(1);
  finishLoad(scripts()[0]);

  await expect(token).resolves.toBe('fresh-token');
});

it('reports the bot check as unavailable while the script keeps failing, and sends nothing', async () => {
  const { result } = startHook();
  act(() => scripts()[0].onerror());

  const token = result.current.getToken();
  act(() => scripts()[0].onerror());

  await expect(token).rejects.toEqual({ code: 'turnstile_unavailable' });
  expect(turnstile.execute).not.toHaveBeenCalled();
});

it('ends a try that is waiting for the script when the page is left, without drawing a widget', async () => {
  const { result, unmount } = startHook();
  const token = result.current.getToken();

  unmount();
  finishLoad(scripts()[0]);

  await expect(token).rejects.toEqual({ code: 'turnstile_unavailable' });
  expect(turnstile.render).not.toHaveBeenCalled();
});

it('draws one widget, in the new language, when the language changes during the load', async () => {
  const { result, rerender } = renderHook(({ language }) => useTurnstile({ enabled: true, language }), {
    initialProps: { language: 'en' },
  });
  rerender({ language: 'bg' });

  finishLoad(scripts()[0]);
  await expect(result.current.getToken()).resolves.toBe('fresh-token');

  expect(turnstile.render).toHaveBeenCalledTimes(1);
  expect(turnstile.render.mock.calls[0][1].language).toBe('bg');
});
