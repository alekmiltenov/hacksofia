import { randomUUID } from 'node:crypto';
import { betterAuth } from 'better-auth';
import { testUtils } from 'better-auth/plugins';
import request from 'supertest';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { app } from '../../app.js';
import type { User } from '../../generated/prisma/client.js';
import { auth } from '../../lib/auth.js';
import { db } from '../../lib/db.js';
import { TERMS_VERSION } from '../../schemas/profile.js';
import { hasError } from '../../../test/has-error.js';

const testAuth = betterAuth({ ...auth.options, plugins: [testUtils()] });
const userId = randomUUID();
const path = '/api/admin/settings';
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

beforeEach(() => {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockRejectedValue(new Error('Unexpected provider request')),
  );
});

afterEach(async () => {
  vi.unstubAllGlobals();
  await db.$transaction([
    db.user.deleteMany({ where: { id: userId } }),
    db.settings.deleteMany({ where: { id: 1 } }),
  ]);
});

it('rejects missing and invalid session cookies', async () => {
  await request(app)
    .get(path)
    .expect('Cache-Control', 'no-store')
    .expect(401)
    .expect(hasError('not_logged_in'));

  const { cookie } = await signIn();
  await request(app)
    .get(path)
    .set('Cookie', `${cookie}invalid`)
    .expect(401)
    .expect(hasError('not_logged_in'));
});

it.each(['expired', 'revoked'])('rejects a %s session', async (state) => {
  const { cookie, session } = await signIn();
  const where = { id: session.id };
  await request(app).get(path).set('Cookie', cookie).expect(200);

  if (state === 'expired') {
    await db.session.update({ where, data: { expiresAt: new Date(0) } });
  } else {
    await db.session.delete({ where });
  }

  await request(app)
    .get(path)
    .set('Cookie', cookie)
    .expect(401)
    .expect(hasError('not_logged_in'));
});

it.each([
  { email: `${userId}@example.com`, emailVerified: true },
  { email: 'master@example.com', emailVerified: false },
])('rejects participant $email with verified=$emailVerified', async (user) => {
  const { cookie } = await signIn({ ...user, role: 'participant' });
  await request(app)
    .get(path)
    .set('Cookie', cookie)
    .expect(403)
    .expect(hasError('forbidden'));
});

it('returns defaults to a stored admin without creating the singleton', async () => {
  const { cookie } = await signIn();
  await request(app)
    .get(path)
    .set('Cookie', cookie)
    .expect('Cache-Control', 'no-store')
    .expect(200, { settings: emptySettings });
  expect(await db.settings.findUnique({ where: { id: 1 } })).toBeNull();

  await db.user.update({
    where: { id: userId },
    data: { role: 'participant' },
  });
  await request(app)
    .get(path)
    .set('Cookie', cookie)
    .expect(403)
    .expect(hasError('forbidden'));
});

it('returns stored settings to the verified master while keeping the public theme hidden', async () => {
  const { cookie } = await signIn({
    email: 'master@example.com',
    emailVerified: true,
    role: 'participant',
  });
  const dates = {
    registrationDeadline: '2027-01-10T00:00:00.000Z',
    startsAt: '2027-02-01T09:00:00.000Z',
    endsAt: '2027-02-03T17:00:00.000Z',
    mentorSelectionOpensAt: '2027-02-01T10:00:00.000Z',
    submissionDeadline: '2027-02-03T09:00:00.000Z',
  };
  const content = {
    locationBg: 'Място',
    locationEn: 'Venue',
    discordUrl: 'https://discord.example/invite',
    themeBg: 'Тайна',
    themeEn: 'Secret',
    themeRevealed: false,
    bannerBg: '',
    bannerEn: 'Welcome',
    leaderboardPublished: true,
    prizeEuros: 2500,
  };
  await db.settings.create({ data: { ...dates, ...content } });
  const settings = { ...dates, ...content };

  await request(app)
    .get(path)
    .set('Cookie', cookie)
    .expect('Cache-Control', 'no-store')
    .expect(200, { settings });
  await request(app)
    .get('/api/settings')
    .set('Cookie', cookie)
    .expect(200, {
      settings: {
        ...settings,
        themeBg: null,
        themeEn: null,
        bannerBg: null,
        isGoogleSignInEnabled: true,
        termsVersion: TERMS_VERSION,
      },
    });
});

it('rejects unknown and repeated query parameters', async () => {
  const { cookie } = await signIn();
  for (const query of ['theme=true', 'theme=true&theme=false']) {
    await request(app)
      .get(`${path}?${query}`)
      .set('Cookie', cookie)
      .expect(400)
      .expect(({ body }) => {
        expect(body).toMatchObject({
          error: 'validation_failed',
          fields: { theme: 'unknown_field' },
        });
      });
  }
});

it.each([
  { type: 'application/json', payload: '{}' },
  { type: 'application/json', payload: '{' },
  { type: 'text/plain', payload: 'theme' },
])('rejects a $type body containing $payload', async ({ type, payload }) => {
  const { cookie } = await signIn();
  await request(app)
    .get(path)
    .set('Cookie', cookie)
    .type(type)
    .send(payload)
    .expect('Cache-Control', 'no-store')
    .expect(400)
    .expect(hasError('validation_failed'));
});

async function signIn(
  user: Pick<User, 'email' | 'emailVerified' | 'role'> = {
    email: `admin-${userId}@example.com`,
    emailVerified: true,
    role: 'admin',
  },
) {
  await db.user.create({ data: { id: userId, name: 'Organizer', ...user } });
  const { test } = await testAuth.$context;
  const { cookies, session } = await test.login({ userId });
  const [cookie] = cookies;
  return { cookie: `${cookie.name}=${cookie.value}`, session };
}
