import request from 'supertest';
import { expect, it } from 'vitest';
import { app } from '../app.js';

// 600 sequential requests take a while on a busy local database.
const TIMEOUT_MS = 60_000;

// This test and the next one use up these routes' limits for requests without a
// Cloudflare address, so no other test here may send such a request to them.
it.each([
  ['post', '/api/auth/sign-in/magic-link'],
  ['get', '/api/auth/magic-link/info'],
] as const)(
  'limits %s %s requests from one IP',
  async (method, path) => {
    const api = request(app);
    await fillBucket(() => api[method](path));
    await expectLimited(api[method](path));
  },
  TIMEOUT_MS,
);

it(
  'shares one verify limit between link scans and confirmations',
  async () => {
    const api = request(app);
    await fillBucket(() => api.get('/api/auth/magic-link/verify'));
    await expectLimited(api.get('/api/auth/magic-link/verify'));
    await expectLimited(api.post('/api/auth/magic-link/verify'));
  },
  TIMEOUT_MS,
);

it.each([
  ['post', '/api/auth/sign-in/magic-link'],
  ['post', '/api/auth/magic-link/verify'],
] as const)(
  'counts visitors behind Cloudflare separately on %s %s',
  async (method, path) => {
    const getRemaining = async (headers: Record<string, string>) => {
      const response = await request(app)[method](path).set(headers);
      return response.get('RateLimit')?.match(/remaining=(\d+)/)?.[1];
    };
    const visitor = { 'CF-Connecting-IP': '203.0.113.1' };

    expect(await getRemaining(visitor)).toBe('599');
    expect(await getRemaining({ 'CF-Connecting-IP': '203.0.113.2' })).toBe(
      '599',
    );
    // One household or phone gets many IPv6 addresses, so a /56 network counts as one.
    expect(await getRemaining({ 'CF-Connecting-IP': '2001:db8:1::1' })).toBe(
      '599',
    );
    expect(await getRemaining({ 'CF-Connecting-IP': '2001:db8:1::2' })).toBe(
      '598',
    );
    // A visitor can send this one, so it must not give them a new limit.
    expect(
      await getRemaining({ ...visitor, 'X-Forwarded-For': '203.0.113.3' }),
    ).toBe('598');
  },
);

async function fillBucket(send: () => request.Test) {
  for (let count = 0; count < 600; count++) {
    await send().expect(400);
  }
}

async function expectLimited(pending: request.Test) {
  const response = await pending
    .expect('Cache-Control', 'no-store')
    .expect('Referrer-Policy', 'no-referrer')
    .expect(429);
  expect(response.body).toMatchObject({ error: 'too_many_requests' });
  expect(response.get('Retry-After')).toBeDefined();
  expect(response.get('Set-Cookie')).toBeUndefined();
}
