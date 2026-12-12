import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { app } from '../app.js';
import { db } from '../lib/db.js';

beforeEach(clearData);
afterEach(clearData);

describe('GET /api/judges', () => {
  it('returns an empty list when there are no judges', async () => {
    await request(app).get('/api/judges').expect(200, { judges: [] });
  });

  it('returns visible judges ordered by name with all public fields', async () => {
    const zed = await db.judge.create({ data: { name: 'Zed' } });
    const ada = await db.judge.create({
      data: {
        name: 'Ada',
        company: 'Example Ltd',
        bioBg: 'Биография',
        bioEn: 'Bio',
        photoUrl: 'https://example.com/ada.png',
      },
    });
    await db.judge.create({ data: { name: 'Hidden', isVisible: false } });

    await request(app)
      .get('/api/judges')
      .expect(200, {
        judges: [
          {
            id: ada.id,
            name: 'Ada',
            company: 'Example Ltd',
            bioBg: 'Биография',
            bioEn: 'Bio',
            photoUrl: 'https://example.com/ada.png',
            isVisible: true,
          },
          {
            id: zed.id,
            name: 'Zed',
            company: null,
            bioBg: null,
            bioEn: null,
            photoUrl: null,
            isVisible: true,
          },
        ],
      });
  });

  it('rejects query parameters', async () => {
    const response = await request(app)
      .get('/api/judges?debug=true')
      .expect(400);
    expect(response.body).toMatchObject({
      error: 'validation_failed',
      fields: { debug: 'unknown_field' },
    });
  });

  it('rejects a request body', async () => {
    await request(app)
      .get('/api/judges')
      .send({ debug: true })
      .expect(400)
      .expect(({ body }) => {
        expect(body).toMatchObject({ error: 'validation_failed' });
      });
  });
});

async function clearData() {
  await db.judge.deleteMany();
}
