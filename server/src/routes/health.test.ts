import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { app } from '../app.js';
import { db } from '../lib/db.js';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('GET /api/health', () => {
  it('returns 200 when PostgreSQL is reachable', async () => {
    const response = await request(app).get('/api/health');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: 'ok' });
  });

  it('returns 503 without leaking database errors when PostgreSQL is unavailable', async () => {
    vi.spyOn(db, '$queryRaw').mockRejectedValueOnce(
      new Error('Connection refused'),
    );

    const response = await request(app).get('/api/health');

    expect(response.status).toBe(503);
    expect(response.body).toEqual({
      error: 'database_unavailable',
      message: 'The database is temporarily unavailable.',
    });
  });

  it('rejects query parameters and request bodies', async () => {
    const query = await request(app).get('/api/health?verbose=true');
    expect(query.status).toBe(400);
    expect(query.body).toMatchObject({
      error: 'validation_failed',
      fields: { verbose: 'unknown_field' },
    });

    const body = await request(app).get('/api/health').send({});
    expect(body.status).toBe(400);
    expect(body.body).toMatchObject({ error: 'validation_failed' });
  });
});
