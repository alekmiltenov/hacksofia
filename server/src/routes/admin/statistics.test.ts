import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { hasError } from '../../../test/has-error.js';
import { loginCookie } from '../../../test/login.js';
import { app } from '../../app.js';
import { db } from '../../lib/db.js';

const adminId = randomUUID();
const participantId = randomUUID();
const path = '/api/admin/statistics';
let cookie: string;

beforeEach(async () => {
  // Already 17 December in Sofia
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-16T22:30Z') });
  await db.user.createMany({
    data: [adminId, participantId].map((id) => ({
      id,
      name: 'Test user',
      email: `${id}@example.com`,
      role: id === adminId ? 'admin' : 'participant',
    })),
  });
  cookie = await loginCookie(adminId);
});

afterEach(async () => {
  vi.useRealTimers();
  await db.visit.deleteMany();
  await db.user.deleteMany({ where: { id: { in: [adminId, participantId] } } });
});

it('is only for admins', async () => {
  await request(app)
    .get(`${path}?days=7`)
    .expect(401)
    .expect(hasError('not_logged_in'));
  await request(app)
    .get(`${path}?days=7`)
    .set('Cookie', await loginCookie(participantId))
    .expect(403)
    .expect(hasError('forbidden'));
});

it.each(['', '?days=8', '?days=7&extra=1'])('rejects "%s"', async (query) => {
  await request(app)
    .get(path + query)
    .set('Cookie', cookie)
    .expect(400)
    .expect(hasError('validation_failed'));
});

it('adds up the visits of the period', async () => {
  await addVisit('2026-12-17', 'Google', { hero: 10, signUp: 20 }, true);
  await addVisit('2026-12-17', 'Google', { hero: 21 });
  await addVisit('2026-12-11', 'ChatGPT', {});
  await addVisit('2026-12-10', 'direct', { faq: 500 });

  expect(await getStatistics(7)).toEqual({
    visitors: 3,
    interacted: 1,
    sawSignUp: 1,
    signUps: 1,
    onPhone: 1,
    averageSeconds: 17,
    days: [
      { day: '2026-12-11', visitors: 1, signUps: 0 },
      { day: '2026-12-12', visitors: 0, signUps: 0 },
      { day: '2026-12-13', visitors: 0, signUps: 0 },
      { day: '2026-12-14', visitors: 0, signUps: 0 },
      { day: '2026-12-15', visitors: 0, signUps: 0 },
      { day: '2026-12-16', visitors: 0, signUps: 0 },
      { day: '2026-12-17', visitors: 2, signUps: 1 },
    ],
    sources: [
      { source: 'Google', group: 'search', visitors: 2, signUps: 1 },
      { source: 'ChatGPT', group: 'ai', visitors: 1, signUps: 0 },
    ],
    places: [
      { country: 'BG', city: null, visitors: 2 },
      { country: 'BG', city: 'Sofia', visitors: 1 },
    ],
    sections: [
      { section: 'signUp', visitors: 1, averageSeconds: 20 },
      { section: 'hero', visitors: 2, averageSeconds: 16 },
    ],
  });
  expect(await getStatistics(30)).toMatchObject({ visitors: 4 });
});

it('keeps the biggest 100 sources when somebody makes up more', async () => {
  await addVisit('2026-12-17', 'Google', {});
  await addVisit('2026-12-17', 'Google', {});
  for (let index = 0; index < 100; index += 1) {
    await addVisit('2026-12-17', `made-up-${index}`, {});
  }
  const { sources } = await getStatistics(7);
  expect(sources).toHaveLength(100);
  expect(sources[0]).toMatchObject({ source: 'Google', visitors: 2 });
});

it('is all zeros without visits', async () => {
  expect(await getStatistics(7)).toMatchObject({
    visitors: 0,
    averageSeconds: 0,
    sources: [],
    sections: [],
  });
});

async function getStatistics(days: number) {
  const response = await request(app)
    .get(`${path}?days=${days}`)
    .set('Cookie', cookie)
    .expect(200)
    .expect('Cache-Control', 'no-store');
  return (response.body as { statistics: { sources: object[] } }).statistics;
}

function addVisit(
  day: string,
  source: string,
  seconds: Record<string, number>,
  hasSignedUp = false,
) {
  return db.visit.create({
    data: {
      day: new Date(day),
      visitorHash: randomUUID(),
      source,
      country: 'BG',
      city: hasSignedUp ? 'Sofia' : null,
      isOnPhone: hasSignedUp,
      hasInteracted: hasSignedUp,
      hasSignedUp,
      sections: {
        create: Object.entries(seconds).map(([section, seconds]) => ({
          section,
          seconds,
        })),
      },
    },
  });
}
