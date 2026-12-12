import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { app } from '../app.js';
import { db } from '../lib/db.js';

beforeEach(async () => {
  await db.track.deleteMany();
});

afterEach(async () => {
  await db.track.deleteMany();
});

describe('GET /api/tracks', () => {
  it('returns an empty list when there are no tracks', async () => {
    await request(app).get('/api/tracks').expect(200, { tracks: [] });
  });

  it('returns tracks ordered by Bulgarian name', async () => {
    const [software, ai, hardware] = await db.track.createManyAndReturn({
      data: [
        { nameBg: 'Софтуер', nameEn: 'Software' },
        { nameBg: 'Изкуствен интелект' },
        { nameBg: 'Хардуер', nameEn: 'Hardware' },
      ],
    });

    await request(app)
      .get('/api/tracks')
      .expect(200, {
        tracks: [
          { id: ai.id, nameBg: 'Изкуствен интелект', nameEn: null },
          { id: software.id, nameBg: 'Софтуер', nameEn: 'Software' },
          { id: hardware.id, nameBg: 'Хардуер', nameEn: 'Hardware' },
        ],
      });
  });

  it('rejects query parameters', async () => {
    const response = await request(app)
      .get('/api/tracks?debug=true')
      .expect(400);
    expect(response.body).toMatchObject({
      error: 'validation_failed',
      fields: { debug: 'unknown_field' },
    });
  });

  it('rejects a request body', async () => {
    await request(app)
      .get('/api/tracks')
      .send({ debug: true })
      .expect(400)
      .expect(({ body }) => {
        expect(body).toMatchObject({ error: 'validation_failed' });
      });
  });
});
