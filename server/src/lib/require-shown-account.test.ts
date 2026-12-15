import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { betterAuth } from 'better-auth';
import { testUtils } from 'better-auth/plugins';
import { app } from '../app.js';
import { hasError } from '../../test/has-error.js';
import { auth, authOrigin } from './auth.js';
import { db } from './db.js';

const testAuth = betterAuth({ ...auth.options, plugins: [testUtils()] });
const adminId = randomUUID();
const participantId = randomUUID();
const userIds = [adminId, participantId];
const trackName = randomUUID();
let adminCookie: string;
let participantCookie: string;

beforeAll(async () => {
  await db.user.createMany({
    data: userIds.map((id) => ({
      id,
      name: 'Before',
      email: `${id}@example.com`,
      role: id === adminId ? 'admin' : 'participant',
    })),
  });
  const { test } = await testAuth.$context;
  [adminCookie, participantCookie] = await Promise.all(
    userIds.map(async (userId) => {
      const {
        cookies: [session],
      } = await test.login({ userId });
      return `${session.name}=${session.value}`;
    }),
  );
});

afterAll(async () => {
  await db.adminLog.deleteMany({ where: { adminId } });
  await db.track.deleteMany({ where: { nameBg: trackName } });
  await db.user.deleteMany({ where: { id: { in: userIds } } });
});

function rename(cookie: string | undefined, shownId?: string) {
  const req = request(app).patch('/api/me').set('Origin', authOrigin);
  if (cookie) req.set('Cookie', cookie);
  if (shownId) req.set('X-Account-Id', shownId);
  return req.send({ name: 'After' });
}

function createTrack(cookie: string, shownId?: string) {
  const req = request(app)
    .post('/api/admin/tracks')
    .set('Origin', authOrigin)
    .set('Cookie', cookie);
  if (shownId) req.set('X-Account-Id', shownId);
  return req.send({ nameBg: trackName });
}

it('refuses a change made for another account, without using up the limit of the one signed in', async () => {
  // More than the 60 changes a minute one person can make
  for (let count = 0; count < 61; count++) {
    await rename(participantCookie, adminId)
      .expect(409)
      .expect('Cache-Control', 'no-store')
      .expect(hasError('account_changed'));
  }
  await expect(
    db.user.findUniqueOrThrow({ where: { id: participantId } }),
  ).resolves.toMatchObject({ name: 'Before' });

  await rename(participantCookie, participantId).expect(200);
});

it('deletes no account that the page did not show', async () => {
  await request(app)
    .delete('/api/me')
    .set('Origin', authOrigin)
    .set('Cookie', participantCookie)
    .set('X-Account-Id', adminId)
    .expect(409)
    .expect(hasError('account_changed'));
  await expect(db.user.count({ where: { id: participantId } })).resolves.toBe(
    1,
  );
});

it('refuses an admin change made for another account, also when the one signed in is no admin', async () => {
  await createTrack(adminCookie, participantId)
    .expect(409)
    .expect(hasError('account_changed'));
  await createTrack(participantCookie, adminId)
    .expect(409)
    .expect(hasError('account_changed'));
  await expect(db.track.count({ where: { nameBg: trackName } })).resolves.toBe(
    0,
  );

  await createTrack(adminCookie, adminId).expect(201);
});

it('works as before without the header', async () => {
  await rename(participantCookie).expect(200);
  await createTrack(adminCookie).expect(201);
  await createTrack(participantCookie)
    .expect(403)
    .expect(hasError('forbidden'));
});

it('says not_logged_in when nobody is signed in, and the header gives no access', async () => {
  await rename(undefined, participantId)
    .expect(401)
    .expect(hasError('not_logged_in'));
  await createTrack('', adminId).expect(401).expect(hasError('not_logged_in'));
  await createTrack(participantCookie, participantId)
    .expect(403)
    .expect(hasError('forbidden'));
});
