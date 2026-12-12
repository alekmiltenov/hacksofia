import request from 'supertest';
import { expect, it } from 'vitest';
import { app } from '../app.js';

it('limits magic-link verification requests from one IP', async () => {
  const api = request(app);
  const path = '/api/auth/magic-link/verify';

  for (let count = 0; count < 120; count++) {
    await api.get(path).expect(400);
  }

  const response = await api
    .get(path)
    .expect('Cache-Control', 'no-store')
    .expect('Referrer-Policy', 'no-referrer')
    .expect(429);

  expect(response.body).toMatchObject({ error: 'too_many_requests' });
  expect(response.get('Retry-After')).toBeDefined();
  expect(response.get('Set-Cookie')).toBeUndefined();
});
