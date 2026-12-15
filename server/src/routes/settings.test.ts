import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { app } from '../app.js';
import { db } from '../lib/db.js';

const emptySettings = {
  registrationDeadline: null,
  startsAt: null,
  endsAt: null,
  locationBg: null,
  locationEn: null,
  discordUrl: null,
  mentorSelectionOpensAt: null,
  submissionDeadline: null,
  themeBg: null,
  themeEn: null,
  themeRevealed: false,
  bannerBg: null,
  bannerEn: null,
  leaderboardPublished: false,
  prizeEuros: 1000,
};

beforeEach(async () => {
  await db.settings.deleteMany();
});

afterEach(async () => {
  await db.settings.deleteMany();
});

describe('GET /api/settings', () => {
  it('returns empty settings when the row does not exist', async () => {
    await request(app)
      .get('/api/settings')
      .expect(200, { settings: emptySettings });
  });

  it('returns the event info and hides the theme until it is revealed', async () => {
    await db.settings.create({
      data: {
        registrationDeadline: new Date('2027-01-10T00:00:00.000Z'),
        startsAt: new Date('2027-02-01T09:00:00.000Z'),
        locationBg: 'Място',
        discordUrl: 'https://discord.example/invite',
        themeBg: 'Тайна',
        themeEn: 'Secret',
        leaderboardPublished: true,
      },
    });

    await request(app)
      .get('/api/settings')
      .expect(200, {
        settings: {
          ...emptySettings,
          registrationDeadline: '2027-01-10T00:00:00.000Z',
          startsAt: '2027-02-01T09:00:00.000Z',
          locationBg: 'Място',
          discordUrl: 'https://discord.example/invite',
          leaderboardPublished: true,
        },
      });
  });

  it('returns the prize, or null once an organizer hides it', async () => {
    await db.settings.create({ data: { prizeEuros: 2500 } });
    await request(app)
      .get('/api/settings')
      .expect(200, { settings: { ...emptySettings, prizeEuros: 2500 } });

    await db.settings.update({ where: { id: 1 }, data: { prizeEuros: null } });
    await request(app)
      .get('/api/settings')
      .expect(200, { settings: { ...emptySettings, prizeEuros: null } });
  });

  it('returns the theme once it is revealed', async () => {
    await db.settings.create({
      data: { themeBg: 'Тема', themeEn: 'Theme', themeRevealed: true },
    });

    await request(app)
      .get('/api/settings')
      .expect(200, {
        settings: {
          ...emptySettings,
          themeBg: 'Тема',
          themeEn: 'Theme',
          themeRevealed: true,
        },
      });
  });

  it('returns an empty banner as null and keeps a filled one', async () => {
    await db.settings.create({ data: { bannerBg: '', bannerEn: 'Welcome' } });

    await request(app)
      .get('/api/settings')
      .expect(200, {
        settings: { ...emptySettings, bannerBg: null, bannerEn: 'Welcome' },
      });
  });

  it('rejects query parameters', async () => {
    const response = await request(app)
      .get('/api/settings?debug=true')
      .expect(400);
    expect(response.body).toMatchObject({
      error: 'validation_failed',
      fields: { debug: 'unknown_field' },
    });
  });

  it('rejects a request body', async () => {
    await request(app)
      .get('/api/settings')
      .send({ debug: true })
      .expect(400)
      .expect(({ body }) => {
        expect(body).toMatchObject({ error: 'validation_failed' });
      });
  });
});
