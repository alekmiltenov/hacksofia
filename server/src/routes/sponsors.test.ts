import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { app } from '../app.js';
import { db } from '../lib/db.js';

beforeEach(clearData);
afterEach(clearData);

describe('GET /api/sponsors', () => {
  it('returns an empty list when there are no sponsors', async () => {
    await request(app).get('/api/sponsors').expect(200, { sponsors: [] });
  });

  it('returns visible sponsors with all public fields', async () => {
    const acme = await db.sponsor.create({
      data: {
        name: 'Acme',
        tier: 'alpha',
        logoUrl: 'https://example.com/acme.png',
        websiteUrl: 'https://example.com',
      },
    });
    const bare = await db.sponsor.create({
      data: { name: 'Bare', tier: 'beta' },
    });
    await db.sponsor.create({
      data: { name: 'Hidden', tier: 'alpha', isVisible: false },
    });

    await request(app)
      .get('/api/sponsors')
      .expect(200, {
        sponsors: [
          {
            id: acme.id,
            name: 'Acme',
            tier: 'alpha',
            logoUrl: 'https://example.com/acme.png',
            websiteUrl: 'https://example.com',
            isVisible: true,
          },
          {
            id: bare.id,
            name: 'Bare',
            tier: 'beta',
            logoUrl: null,
            websiteUrl: null,
            isVisible: true,
          },
        ],
      });
  });

  it('orders by tier (alpha, beta, gamma, partner) then name', async () => {
    // Created out of order, so neither insertion order nor name order wins.
    const partnerA = await db.sponsor.create({
      data: { name: 'A partner', tier: 'partner' },
    });
    const gammaB = await db.sponsor.create({
      data: { name: 'B gamma', tier: 'gamma' },
    });
    const alphaZ = await db.sponsor.create({
      data: { name: 'Z alpha', tier: 'alpha' },
    });
    const betaC = await db.sponsor.create({
      data: { name: 'C beta', tier: 'beta' },
    });
    const alphaA = await db.sponsor.create({
      data: { name: 'A alpha', tier: 'alpha' },
    });

    const response = await request(app).get('/api/sponsors').expect(200);
    const { sponsors } = response.body as { sponsors: { id: string }[] };
    expect(sponsors.map(({ id }) => id)).toEqual([
      alphaA.id,
      alphaZ.id,
      betaC.id,
      gammaB.id,
      partnerA.id,
    ]);
  });

  it('rejects query parameters', async () => {
    const response = await request(app)
      .get('/api/sponsors?debug=true')
      .expect(400);
    expect(response.body).toMatchObject({
      error: 'validation_failed',
      fields: { debug: 'unknown_field' },
    });
  });

  it('rejects a request body', async () => {
    await request(app)
      .get('/api/sponsors')
      .send({ debug: true })
      .expect(400)
      .expect(({ body }) => {
        expect(body).toMatchObject({ error: 'validation_failed' });
      });
  });
});

async function clearData() {
  await db.sponsor.deleteMany();
}
