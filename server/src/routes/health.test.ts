import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { app } from '../app.js';
import { db, healthDb } from '../lib/db.js';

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
    vi.spyOn(healthDb, '$queryRaw').mockRejectedValueOnce(
      new Error('Connection refused'),
    );

    const response = await request(app).get('/api/health');

    expect(response.status).toBe(503);
    expect(response.body).toEqual({
      error: 'database_unavailable',
      message: 'The database is temporarily unavailable.',
    });
  });

  it('answers while every other connection is busy', async () => {
    const { promise: released, resolve: release } =
      Promise.withResolvers<void>();
    let held = 0;
    const holdConnections = Array.from({ length: 20 }, () =>
      db.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT 1`;
        held += 1;
        await released;
      }),
    );
    await expect.poll(() => held).toBe(20);

    const health = await request(app).get('/api/health');
    release();
    await Promise.all(holdConnections);

    expect(health.status).toBe(200);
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
