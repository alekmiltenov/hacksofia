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
});
