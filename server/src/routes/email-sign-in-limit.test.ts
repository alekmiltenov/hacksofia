import request from 'supertest';
import { expect, it } from 'vitest';
import { app } from '../app.js';

it.each([
  ['post', '/api/auth/sign-in/magic-link'],
  ['get', '/api/auth/magic-link/verify'],
  ['get', '/api/auth/magic-link/info'],
] as const)('limits %s %s requests from one IP', async (method, path) => {
  const api = request(app);

  for (let count = 0; count < 600; count++) {
    await api[method](path).expect(400);
  }

  const response = await api[method](path)
    .expect('Cache-Control', 'no-store')
    .expect('Referrer-Policy', 'no-referrer')
    .expect(429);

  expect(response.body).toMatchObject({ error: 'too_many_requests' });
  expect(response.get('Retry-After')).toBeDefined();
  expect(response.get('Set-Cookie')).toBeUndefined();
});

it('shares the callback limit between link scans and confirmations', async () => {
  const response = await request(app)
    .post('/api/auth/magic-link/verify')
    .expect(429);
  expect(response.body).toMatchObject({ error: 'too_many_requests' });
});
