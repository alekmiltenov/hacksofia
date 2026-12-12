import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { app } from './app.js';

describe('API middleware', () => {
  it('returns a JSON 404 for an unknown API route', async () => {
    const response = await request(app).get('/api/unknown');

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      error: 'not_found',
      message: 'This API route does not exist.',
    });
  });

  it('returns a validation error for malformed JSON', async () => {
    const response = await request(app)
      .post('/api/health')
      .type('json')
      .send('{"name":');

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      error: 'validation_failed',
      message: 'The JSON body is malformed.',
    });
  });

  it.each([
    ['get', '/api/me', 'Content-Type', 'application/json; charset=iso-8859-1'],
    [
      'post',
      '/api/auth/sign-out',
      'Content-Type',
      'application/json; charset=iso-8859-1',
    ],
    ['get', '/api/me', 'Content-Encoding', 'unsupported'],
    ['post', '/api/auth/sign-out', 'Content-Encoding', 'unsupported'],
  ] as const)(
    'returns a validation error for %s %s with unsupported %s',
    async (method, path, header, value) => {
      const response = await request(app)
        [method](path)
        .type('json')
        .set(header, value)
        .send('{}')
        .expect(400);

      expect(response.body).toEqual({
        error: 'validation_failed',
        message:
          'The JSON body uses an unsupported charset or content encoding.',
      });
      expect(response.get('Set-Cookie')).toBeUndefined();
    },
  );

  it('rejects JSON larger than 100 KB', async () => {
    const response = await request(app)
      .post('/api/health')
      .send({ name: 'a'.repeat(100 * 1024) });

    expect(response.status).toBe(413);
    expect(response.body).toEqual({
      error: 'payload_too_large',
      message: 'The JSON body exceeds 100 KB.',
    });
  });

  it('sets security headers', async () => {
    const response = await request(app).get('/api/health');

    expect(response.get('X-Content-Type-Options')).toBe('nosniff');
  });
});
