import request from 'supertest';
import { afterEach, expect, it } from 'vitest';
import {
  confirmEmailLink,
  email,
  expectUser,
  requestEmailLink,
  sessionCookie,
  subject,
} from '../../test/google-sign-in.js';
import { app } from '../app.js';
import { authOrigin } from '../lib/auth.js';
import { db } from '../lib/db.js';

const verifyPath = '/api/auth/magic-link/verify';
const infoPath = '/api/auth/magic-link/info';

afterEach(async () => {
  await db.verification.deleteMany({ where: { value: { contains: subject } } });
});

it('lets link scanners open the link without redeeming it, then signs in on confirmation', async () => {
  const token = await requestEmailLink(email);
  const confirmUrl = `${authOrigin}/sign-in/confirm?token=${token}`;

  for (let scan = 0; scan < 3; scan++) {
    await request(app)
      .get(verifyPath)
      .query({ token })
      .expect(303)
      .expect('Location', confirmUrl)
      .expect('Cache-Control', 'no-store')
      .expect('Referrer-Policy', 'no-referrer')
      .expect(({ headers }) => expect(headers['set-cookie']).toBeUndefined());
    await request(app)
      .head(verifyPath)
      .query({ token })
      .expect(303)
      .expect('Location', confirmUrl);
    await getInfo(token)
      .expect(200, { email })
      .expect('Cache-Control', 'no-store')
      .expect('Referrer-Policy', 'no-referrer')
      .expect(({ headers }) => expect(headers['set-cookie']).toBeUndefined());
    await request(app).head(infoPath).query({ token }).expect(200);
  }
  expect(await db.user.findUnique({ where: { email } })).toBeNull();

  const response = await confirmEmailLink(token)
    .expect('Cache-Control', 'no-store')
    .expect('Referrer-Policy', 'no-referrer');
  const cookie = sessionCookie(response, 204);
  const user = await db.user.findUniqueOrThrow({ where: { email } });
  expect(user).toMatchObject({ emailVerified: true, locale: 'en' });
  expect(await db.session.count({ where: { userId: user.id } })).toBe(1);
  await expectUser(cookie, { id: user.id, email });

  for (const replay of [confirmEmailLink(token), getInfo(token)]) {
    await replay.expect(400).expect(({ body, headers }) => {
      expect(body).toMatchObject({ error: 'invalid_sign_in_link' });
      expect(headers['set-cookie']).toBeUndefined();
    });
  }
  expect(await db.session.count({ where: { userId: user.id } })).toBe(1);
});

it.each([
  ['a missing Origin', undefined],
  ['another Origin', 'https://attacker.example'],
  ['the null Origin', 'null'],
])(
  'refuses confirmation with %s and keeps the link usable',
  async (_, origin) => {
    const token = await requestEmailLink(email);
    const confirm = request(app).post(verifyPath).send({ token });
    if (origin) confirm.set('Origin', origin);
    const response = await confirm.expect(403);
    expect(response.body).toMatchObject({ error: 'forbidden' });
    expect(response.get('Set-Cookie')).toBeUndefined();
    expect(await db.user.findUnique({ where: { email } })).toBeNull();

    await getInfo(token).expect(200, { email });
    sessionCookie(await confirmEmailLink(token), 204);
  },
);

it('validates confirmation and info requests strictly', async () => {
  const token = await requestEmailLink(email);
  const confirm = () => request(app).post(verifyPath).set('Origin', authOrigin);
  await confirm().send({}).expect(400);
  await confirm().send({ token: 'short' }).expect(400);
  await confirm().send({ token, callbackURL: '/' }).expect(400);
  await confirm().query({ token }).send({ token }).expect(400);
  await confirm().type('form').send({ token }).expect(400);
  await request(app).get(verifyPath).expect(400);
  await request(app).get(verifyPath).query({ token: 'short' }).expect(400);
  await request(app)
    .get(`${verifyPath}?token=${token}&callbackURL=https://other.example`)
    .expect(400);
  await request(app)
    .get(`${verifyPath}?token=${token}&token=${token}`)
    .expect(400);
  await request(app).get(infoPath).expect(400);
  await request(app).get(`${infoPath}?token=${token}&extra=1`).expect(400);
  await request(app)
    .get(infoPath)
    .query({ token })
    .set('Content-Type', 'application/json')
    .send({ token })
    .expect(400);

  const unknown = 'A'.repeat(32);
  for (const response of [
    await confirmEmailLink(unknown),
    await getInfo(unknown),
  ]) {
    expect(response.status).toBe(400);
    expect(response.body).toMatchObject({ error: 'invalid_sign_in_link' });
  }
  await getInfo(token).expect(200, { email });
});

it('rejects an expired link on info and confirmation without creating an account', async () => {
  const token = await requestEmailLink(email);
  await db.verification.updateMany({
    where: { value: { contains: email } },
    data: { expiresAt: new Date(Date.now() - 1000) },
  });
  for (const response of [
    await getInfo(token),
    await confirmEmailLink(token),
  ]) {
    expect(response.status).toBe(400);
    expect(response.body).toMatchObject({ error: 'invalid_sign_in_link' });
    expect(response.get('Set-Cookie')).toBeUndefined();
  }
  expect(await db.user.findUnique({ where: { email } })).toBeNull();
});

it('issues exactly one session when the same link is confirmed concurrently', async () => {
  const token = await requestEmailLink(email);
  const responses = await Promise.all(
    Array.from({ length: 5 }, () => confirmEmailLink(token)),
  );
  expect(responses.map(({ status }) => status).sort()).toEqual([
    204, 400, 400, 400, 400,
  ]);
  expect(
    responses.filter((response) => response.get('Set-Cookie')),
  ).toHaveLength(1);
  const user = await db.user.findUniqueOrThrow({ where: { email } });
  expect(await db.session.count({ where: { userId: user.id } })).toBe(1);
});

it('enforces the registration deadline at confirmation and signs in existing users', async () => {
  const token = await requestEmailLink(email);
  const existing = await db.user.create({
    data: {
      id: `${subject}-returning`,
      email: `${subject}-returning@gmail.com`,
      name: '',
      emailVerified: true,
    },
  });
  await db.settings.create({ data: { registrationDeadline: new Date() } });
  await getInfo(token).expect(200, { email });
  const blocked = await confirmEmailLink(token).expect(409);
  expect(blocked.body).toMatchObject({ error: 'registration_closed' });
  expect(blocked.get('Set-Cookie')).toBeUndefined();
  expect(await db.user.findUnique({ where: { email } })).toBeNull();
  await confirmEmailLink(token).expect(400);

  const returning = await requestEmailLink(existing.email);
  sessionCookie(await confirmEmailLink(returning), 204);
  expect(await db.session.count({ where: { userId: existing.id } })).toBe(1);
});

it('keeps neither the IP address nor the browser on the new session', async () => {
  const token = await requestEmailLink(email);
  const response = await confirmEmailLink(token)
    .set('User-Agent', 'Test browser')
    .set('CF-Connecting-IP', '203.0.113.7')
    .set('X-Forwarded-For', '203.0.113.7');
  const cookie = sessionCookie(response, 204);
  const [sessionToken] = decodeURIComponent(cookie.split('=')[1]).split('.');
  const session = await db.session.findUniqueOrThrow({
    where: { token: sessionToken },
  });
  // Without an address better-auth stores nothing, and localhost in tests.
  expect(['', '127.0.0.1']).toContain(session.ipAddress);
  expect(session.userAgent).toBeFalsy();
});

function getInfo(token: string) {
  return request(app).get(infoPath).query({ token });
}
