import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { hasError } from '../../test/has-error.js';
import { loginCookie } from '../../test/login.js';
import { app } from '../app.js';
import { authOrigin } from '../lib/auth.js';
import { db } from '../lib/db.js';

const phone = 'Mozilla/5.0 (iPhone) Version/18.0 Mobile/15E148 Safari/604.1';
const computer = 'Mozilla/5.0 (Windows NT 10.0) Chrome/140.0 Safari/537.36';
const adminId = randomUUID();
const participantId = randomUUID();

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-17T10:00Z') });
  await db.user.createMany({
    data: [adminId, participantId].map((id) => ({
      id,
      name: 'Test user',
      email: `${id}@example.com`,
      role: id === adminId ? 'admin' : 'participant',
      createdAt: new Date(),
    })),
  });
});

afterEach(async () => {
  vi.useRealTimers();
  await db.visit.deleteMany();
  await db.user.deleteMany({ where: { id: { in: [adminId, participantId] } } });
});

it('keeps one row per visitor per day and adds up the time', async () => {
  await report({ referrer: 'www.google.com', seconds: { hero: 5 } });
  await report({
    referrer: 'www.bing.com',
    hasInteracted: true,
    seconds: { hero: 3, signUp: 10 },
  });
  await report({ seconds: {} });

  expect(await savedVisits()).toEqual([
    {
      day: new Date('2026-12-17'),
      visitorHash: expect.any(String) as string,
      source: 'Google',
      country: null,
      city: null,
      isOnPhone: false,
      hasInteracted: true,
      hasSignedUp: false,
      sections: [
        { section: 'hero', seconds: 8 },
        { section: 'signUp', seconds: 10 },
      ],
    },
  ]);
});

it('counts two tabs of a new visitor that report at once as one', async () => {
  // The order the tabs saw the sections in
  const tabs = [
    { hero: 1, facts: 1, how: 1 },
    { how: 1, facts: 1, hero: 1 },
  ];
  await Promise.all(
    Array.from({ length: 20 }, (_, index) =>
      report({ seconds: tabs[index % 2] }),
    ),
  );
  expect(await savedVisits()).toMatchObject([
    {
      sections: [
        { section: 'facts', seconds: 20 },
        { section: 'hero', seconds: 20 },
        { section: 'how', seconds: 20 },
      ],
    },
  ]);
});

it('tells browsers and addresses apart, but not one person on two days', async () => {
  await report({}, { 'CF-Connecting-IP': '203.0.113.1' });
  await report({}, { 'CF-Connecting-IP': '203.0.113.2' });
  await report({}, { 'CF-Connecting-IP': '203.0.113.2', 'User-Agent': phone });
  // Midnight in Sofia
  vi.setSystemTime('2026-12-17T22:00Z');
  await report({}, { 'CF-Connecting-IP': '203.0.113.1' });

  const visits = await savedVisits();
  expect(new Set(visits.map(({ visitorHash }) => visitorHash)).size).toBe(4);
  expect(visits.filter(({ isOnPhone }) => isOnPhone)).toHaveLength(1);
  expect(
    visits.filter(({ day }) => day.getTime() === Date.parse('2026-12-18')),
  ).toHaveLength(1);
});

it('reads the country and city from Cloudflare', async () => {
  // Node sends the headers of a request with a body as UTF-8, like Cloudflare.
  await report({}, { 'CF-IPCountry': 'SE', 'CF-IPCity': 'Göteborg' });
  await report({}, { 'CF-IPCountry': 'XX', 'User-Agent': phone });

  const places = (await savedVisits()).map(({ country, city }) => [
    country,
    city,
  ]);
  expect(places).toHaveLength(2);
  expect(places).toEqual(
    expect.arrayContaining([
      ['SE', 'Göteborg'],
      [null, null],
    ]),
  );
});

it('marks a visit as a sign-up only on the day of the account', async () => {
  const Cookie = await loginCookie(participantId);
  await report({});
  await report({}, { Cookie });
  expect(await savedVisits()).toMatchObject([{ hasSignedUp: true }]);

  vi.setSystemTime('2026-12-18T10:00Z');
  await report({}, { Cookie });
  expect(await db.visit.count({ where: { hasSignedUp: false } })).toBe(1);
});

it('does not count organizers and bots', async () => {
  await report({}, { Cookie: await loginCookie(adminId) });
  await report({}, { 'User-Agent': 'Googlebot/2.1' });
  await report({}, { 'User-Agent': '' });
  expect(await savedVisits()).toEqual([]);
});

it('leaves out a strange source but keeps the visit', async () => {
  await report({ utmSource: 'x'.repeat(51), referrer: 'not a host' });
  expect(await savedVisits()).toMatchObject([{ source: 'direct' }]);
});

it.each([
  { seconds: { unknown: 5 } },
  { seconds: { hero: 86_401 } },
  { seconds: { hero: 0 } },
  { email: 'someone@example.com' },
])('rejects %j', async (body) => {
  await send(body).expect(400).expect(hasError('validation_failed'));
  expect(await savedVisits()).toEqual([]);
});

it('takes reports only from the site', async () => {
  await send({}, { Origin: 'https://other.example' })
    .expect(403)
    .expect(hasError('forbidden'));
});

function report(body: object, headers: Record<string, string> = {}) {
  return send(body, headers).expect(204);
}

function send(body: object, headers: Record<string, string> = {}) {
  return request(app)
    .post('/api/visits')
    .set({ Origin: authOrigin, 'User-Agent': computer, ...headers })
    .send({
      utmSource: null,
      referrer: null,
      hasInteracted: false,
      seconds: {},
      ...body,
    });
}

function savedVisits() {
  return db.visit.findMany({
    include: {
      sections: {
        select: { section: true, seconds: true },
        orderBy: { section: 'asc' },
      },
    },
  });
}
