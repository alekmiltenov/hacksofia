import { afterEach, expect, test, vi } from 'vitest';
import { request } from './client.js';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

// A fetch that never answers, like a phone that lost its signal; it ends when the request's signal aborts.
function stubSilentFetch() {
  const fetch = vi.fn((_url, { signal }) => new Promise((_resolve, reject) => {
    signal?.addEventListener('abort', () => reject(signal.reason));
  }));
  vi.stubGlobal('fetch', fetch);
  return fetch;
}

// The browser aborts the signal itself after the time; the test aborts it the same way, at once.
function stubTimeout() {
  const controller = new AbortController();
  const timeout = vi.spyOn(AbortSignal, 'timeout').mockReturnValue(controller.signal);
  return { timeout, expire: () => controller.abort(new DOMException('signal timed out', 'TimeoutError')) };
}

test('a read without an answer ends after 20 seconds, as a lost connection does', async () => {
  const { timeout, expire } = stubTimeout();
  stubSilentFetch();

  const result = request('/teams').catch((error) => error);
  expire();

  const error = await result;
  expect(timeout).toHaveBeenCalledWith(20_000);
  expect(error).toBeInstanceOf(TypeError); // what fetch throws when the server can't be reached
  expect(error.code).toBeUndefined(); // pages read `code` as the backend's error code
});

test.each(['POST', 'PATCH', 'DELETE'])('a %s waits longer than the server itself does', async (method) => {
  const { timeout } = stubTimeout();
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(null, { status: 204 })));

  await request('/me', { method });

  expect(timeout).toHaveBeenCalledWith(45_000);
});

test('a request is not sent a second time by itself', async () => {
  const { expire } = stubTimeout();
  const fetch = stubSilentFetch();

  const result = request('/teams').catch(() => {});
  expire();
  await result;

  expect(fetch).toHaveBeenCalledTimes(1);
});

test('a call without a time limit has no signal', async () => {
  const { timeout } = stubTimeout();
  const fetch = vi.fn().mockResolvedValue(new Response('{}'));
  vi.stubGlobal('fetch', fetch);

  await request('/admin/snapshot', { hasTimeout: false });

  expect(timeout).not.toHaveBeenCalled();
  expect(fetch.mock.calls[0][1].signal).toBeUndefined();
});

test('without AbortSignal.timeout (Safari before 16) the request still goes out', async () => {
  vi.stubGlobal('AbortSignal', {});
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{"ok":true}')));

  expect(await request('/teams')).toEqual({ ok: true });
});
