import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { app } from '../app.js';
import { db, healthDb } from '../lib/db.js';

afterEach(() => {
  vi.restoreAllMocks();
});

// Each query is short, so the 5 second query limit on healthDb doesn't cut the hold.
function holdConnection(client: typeof db, seconds: number) {
  return client.$transaction(
    async (tx) => {
      await tx.$executeRaw`SELECT pg_sleep(${seconds / 2})`;
      await tx.$executeRaw`SELECT pg_sleep(${seconds / 2})`;
    },
    { timeout: 10000 },
  );
}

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

  it('answers while the main pool is full, and makes requests wait past 5 seconds', async () => {
    const holdConnections = Array.from({ length: 20 }, () =>
      holdConnection(db, 5.5),
    );
    const startedAt = Date.now();
    // Supertest sends nothing until the request is awaited.
    const waitingRequest = Promise.resolve(request(app).get('/api/mentors'));

    const waitingTransaction = db.$transaction((tx) => tx.mentor.count());

    const health = await request(app).get('/api/health');
    expect(health.status).toBe(200);

    // The health check has one connection and gives up after 5 seconds.
    const holdHealthConnection = holdConnection(healthDb, 5.3);
    const failedHealth = await request(app).get('/api/health');
    expect(failedHealth.status).toBe(503);
    expect(Date.now() - startedAt).toBeGreaterThanOrEqual(4900);

    const waited = await waitingRequest;
    expect(waited.status).toBe(200);
    await expect(waitingTransaction).resolves.toEqual(expect.any(Number));
    expect(Date.now() - startedAt).toBeGreaterThanOrEqual(5400);
    await Promise.all([...holdConnections, holdHealthConnection]);
  }, 15000);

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
