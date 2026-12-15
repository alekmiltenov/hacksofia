import { randomUUID } from 'node:crypto';
import { betterAuth } from 'better-auth';
import { testUtils } from 'better-auth/plugins';
import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';
import { app } from '../app.js';
import { auth, authOrigin } from '../lib/auth.js';
import { db } from '../lib/db.js';
import { TERMS_VERSION } from '../schemas/profile.js';

const testAuth = betterAuth({ ...auth.options, plugins: [testUtils()] });
const userId = randomUUID();
const profile = {
  name: 'Participant Name',
  email: `${userId}@example.com`,
  school: 'School Name',
  grade: '10',
  skills: ['backend'],
  github: 'participant',
  bio: 'Looking forward to the event.',
  avatar: null,
  tshirtSize: 'M',
  termsVersion: TERMS_VERSION,
  termsAcceptedAt: '2026-12-15T10:00:00.000Z',
  allergiesConsentAt: '2026-12-15T10:00:00.000Z',
  allergies: 'Nuts',
  phone: '+359888888888',
  locale: 'en' as const,
  role: 'participant' as const,
};

afterEach(async () => {
  await db.user.deleteMany({ where: { id: userId } });
});

describe('GET /api/me', () => {
  it('returns a non-cacheable anonymous response without a cookie', async () => {
    await request(app)
      .get('/api/me')
      .expect('Cache-Control', 'no-store')
      .expect(200, {
        user: null,
      });
  });

  it('returns only the signed-in user and the documented fields', async () => {
    const { user, cookie, session, cookies } = await signIn();
    await db.account.create({
      data: {
        id: userId,
        userId,
        providerId: 'google',
        accountId: userId,
        accessToken: 'private-provider-token',
      },
    });
    await request(app)
      .get('/api/me')
      .set('Cookie', cookie)
      .expect('Cache-Control', 'no-store')
      .expect(200, {
        user: { id: user.id, ...profile, isProfileComplete: true },
        team: null,
        joinRequests: [],
        invitations: [],
      });

    expect(cookies[0]).toMatchObject({
      name: '__Host-better-auth.session_token',
      httpOnly: true,
      secure: true,
      sameSite: 'Lax',
      path: '/',
    });
    const stored = await db.session.findUniqueOrThrow({
      where: { id: session.id },
    });
    expect(stored.expiresAt.getTime() - stored.createdAt.getTime()).toBeCloseTo(
      30 * 24 * 60 * 60 * 1000,
      -3,
    );
    expect(cookies[0].expires).toBeCloseTo(
      stored.expiresAt.getTime() / 1000,
      -1,
    );
  });

  it('treats expired sessions and invalid cookies as logged out', async () => {
    const { cookie, session } = await signIn();
    await request(app)
      .get('/api/me')
      .set('Cookie', `${cookie}invalid`)
      .expect(200, { user: null });
    await db.session.update({
      where: { id: session.id },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });

    await request(app)
      .get('/api/me')
      .set('Cookie', cookie)
      .expect(200, { user: null });
  });

  it.each([
    ['master@example.com', true, 'participant', 'master_admin'],
    ['master@example.com', false, 'participant', 'participant'],
    [`admin-${userId}@example.com`, true, 'admin', 'admin'],
  ] as const)(
    'resolves %s (verified=%s, stored=%s) as %s',
    async (email, emailVerified, role, expected) => {
      const { cookie } = await signIn({ email, emailVerified, role });
      const response = await request(app)
        .get('/api/me')
        .set('Cookie', cookie)
        .expect(200);

      expect(response.body).toMatchObject({ user: { role: expected } });
      expect(await db.user.findUnique({ where: { id: userId } })).toMatchObject(
        { role },
      );
    },
  );

  it('rejects attempts to supply a user or role', async () => {
    const response = await request(app)
      .get('/api/me')
      .query({ email: 'master@example.com', role: 'master_admin' })
      .expect(400);

    expect(response.body).toMatchObject({
      error: 'validation_failed',
      fields: { email: 'unknown_field', role: 'unknown_field' },
    });
  });
});

describe('POST /api/auth/sign-out', () => {
  it('revokes only the current session and expires its cookie', async () => {
    const { cookie, session } = await signIn();
    const { test } = await testAuth.$context;
    const other = await test.login({ userId });
    const response = await request(app)
      .post('/api/auth/sign-out')
      .set('Origin', authOrigin)
      .set('Cookie', cookie)
      .expect(200, { success: true });

    expect(response.get('Set-Cookie')?.[0]).toMatch(
      /^__Host-better-auth\.session_token=; Path=\/; Expires=Thu, 01 Jan 1970 00:00:00 GMT; HttpOnly; Secure; SameSite=Lax$/,
    );
    expect(
      await db.session.findUnique({ where: { id: session.id } }),
    ).toBeNull();
    await request(app)
      .get('/api/me')
      .set('Cookie', cookie)
      .expect(200, { user: null });
    await request(app)
      .patch('/api/me')
      .set('Cookie', cookie)
      .send({ name: 'Updated Name' })
      .expect(401);
    expect(
      await db.session.findUnique({ where: { id: other.session.id } }),
    ).not.toBeNull();
  });

  it.each([undefined, 'https://other.example'])(
    'does not expire a cookie when none was sent (origin %s)',
    async (origin) => {
      const logout = request(app).post('/api/auth/sign-out');
      if (origin) logout.set('Origin', origin);
      const response = await logout.expect(200, { success: true });

      expect(response.get('Set-Cookie')).toBeUndefined();
    },
  );

  it.each([undefined, 'https://other.example'])(
    'rejects a cookie with origin %s',
    async (origin) => {
      const { cookie, session } = await signIn();
      const logout = request(app)
        .post('/api/auth/sign-out')
        .set('Cookie', cookie);
      if (origin) logout.set('Origin', origin);
      const response = await logout.expect(403);

      expect(response.body).toMatchObject({ error: 'forbidden' });
      expect(
        await db.session.findUnique({ where: { id: session.id } }),
      ).not.toBeNull();
    },
  );

  it('rejects unknown sign-out fields', async () => {
    const response = await request(app)
      .post('/api/auth/sign-out')
      .send({ callbackURL: '/' })
      .expect(400);

    expect(response.body).toMatchObject({
      error: 'validation_failed',
      fields: { callbackURL: 'unknown_field' },
    });
  });

  it.each([
    ['get', 'get-session'],
    ['post', 'change-email'],
    ['post', 'update-user'],
    ['post', 'delete-user'],
    ['post', 'sign-up/email'],
    ['post', 'sign-in/social'],
  ] as const)('keeps the library %s %s route private', async (method, path) => {
    const { cookie } = await signIn();
    const response = await request(app)
      [method](`/api/auth/${path}`)
      .set('Origin', authOrigin)
      .set('Cookie', cookie)
      .expect(404);

    expect(response.body).toMatchObject({ error: 'not_found' });
  });
});

it.each([
  ['get', '/api/me', 'text/plain'],
  ['post', '/api/auth/sign-out', 'application/x-www-form-urlencoded'],
] as const)('rejects a %s %s body of type %s', async (method, path, type) => {
  const response = await request(app)
    [method](path)
    .type(type)
    .send('unexpected=field')
    .expect(400);

  expect(response.body).toMatchObject({ error: 'validation_failed' });
  expect(response.get('Set-Cookie')).toBeUndefined();
});

async function signIn(overrides?: {
  email: string;
  emailVerified: boolean;
  role: 'admin' | 'participant';
}) {
  const user = await db.user.create({
    data: {
      ...profile,
      id: userId,
      image: 'https://example.com/private.png',
      ...overrides,
    },
  });
  const { test } = await testAuth.$context;
  const login = await test.login({ userId });
  const [cookie] = login.cookies;
  return { ...login, user, cookie: `${cookie.name}=${cookie.value}` };
}
