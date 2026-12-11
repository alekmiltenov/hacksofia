import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { app } from '../app.js';

describe('GET /api/health', () => {
  it('returns 200 with status ok', async () => {
    const response = await request(app).get('/api/health');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: 'ok' });
  });

  it('does not return 200 for an unknown route under /api', async () => {
    const response = await request(app).get('/api/unknown');

    expect(response.status).not.toBe(200);
  });
});
