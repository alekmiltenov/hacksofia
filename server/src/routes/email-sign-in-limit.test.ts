import request from 'supertest';
import { expect, it } from 'vitest';
import { app } from '../app.js';

// 600 sequential requests take a while on a busy local database.
const TIMEOUT_MS = 60_000;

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

// Each test fills its own bucket, so this one must be the only test that touches verify.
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
