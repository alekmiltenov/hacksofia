import { randomUUID } from 'node:crypto';
import { betterAuth } from 'better-auth';
import { testUtils } from 'better-auth/plugins';
import request from 'supertest';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { app } from '../../app.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { auth, authOrigin } from '../../lib/auth.js';
import { db } from '../../lib/db.js';

const testAuth = betterAuth({ ...auth.options, plugins: [testUtils()] });
const ids = [randomUUID(), randomUUID(), randomUUID(), randomUUID()];
const [masterId, adminId, participantId, unverifiedMasterId] = ids;
const path = '/api/admin/admins';

beforeEach(cleanup);
afterEach(cleanup);

async function cleanup() {
  await db.adminLog.deleteMany({
    where: { OR: [{ adminId: { in: ids } }, { targetId: { in: ids } }] },
  });
  await db.user.deleteMany({ where: { id: { in: ids } } });
}

it('rejects a visitor across all endpoints', async () => {
  await request(app)
    .get(path)
    .expect('Cache-Control', 'no-store')
    .expect(401)
    .expect(hasError('not_logged_in'));
  await request(app)
    .post(path)
    .set('Origin', authOrigin)
    .send({ userId: participantId })
    .expect(401)
    .expect(hasError('not_logged_in'));
  await request(app)
    .delete(`${path}/${adminId}`)
    .set('Origin', authOrigin)
    .expect(401)
    .expect(hasError('not_logged_in'));
});

it('rejects participants and plain or unverified admins with 403', async () => {
  const participantCookie = await signIn(participantId, {
    email: `participant-${participantId}@example.com`,
    role: 'participant',
  });
  const adminCookie = await signIn(adminId, {
    email: `admin-${adminId}@example.com`,
    role: 'admin',
  });
  const unverifiedMasterAdminCookie = await signIn(unverifiedMasterId, {
    email: 'master@example.com',
    emailVerified: false,
    role: 'admin',
  });

  for (const cookie of [
    participantCookie,
    adminCookie,
    unverifiedMasterAdminCookie,
  ]) {
    await request(app)
      .get(path)
      .set('Cookie', cookie)
      .expect('Cache-Control', 'no-store')
      .expect(403)
      .expect(hasError('forbidden'));
    await request(app)
      .post(path)
      .set('Cookie', cookie)
      .set('Origin', authOrigin)
      .send({ userId: participantId })
      .expect(403)
      .expect(hasError('forbidden'));
    await request(app)
      .delete(`${path}/${adminId}`)
      .set('Cookie', cookie)
      .set('Origin', authOrigin)
      .expect(403)
      .expect(hasError('forbidden'));
  }

  await db.user.update({
    where: { id: unverifiedMasterId },
    data: { role: 'participant' },
  });
  await request(app)
    .get(path)
    .set('Cookie', unverifiedMasterAdminCookie)
    .expect(403)
    .expect(hasError('forbidden'));

  expect(await db.adminLog.count()).toBe(0);
});

it('requires a matching Origin on writes and accepts HEAD without Origin', async () => {
  const cookie = await signInMaster();

  await request(app)
    .head(path)
    .set('Cookie', cookie)
    .expect('Cache-Control', 'no-store')
    .expect(200);

  for (const badOrigin of [undefined, 'https://evil.example']) {
    const post = request(app)
      .post(path)
      .set('Cookie', cookie)
      .send({ userId: participantId });
    if (badOrigin) post.set('Origin', badOrigin);
    await post.expect(403).expect(hasError('forbidden'));

    const del = request(app).delete(`${path}/${adminId}`).set('Cookie', cookie);
    if (badOrigin) del.set('Origin', badOrigin);
    await del.expect(403).expect(hasError('forbidden'));
  }
});

it('validates query parameters, request bodies, and path parameters', async () => {
  const cookie = await signInMaster();

  await request(app)
    .get(`${path}?extra=1`)
    .set('Cookie', cookie)
    .expect(400)
    .expect(hasError('validation_failed'));
  await request(app)
    .get(path)
    .set('Cookie', cookie)
    .send({})
    .expect(400)
    .expect(hasError('validation_failed'));

  for (const body of [
    {},
    { userId: '' },
    { userId: 'bad/id' },
    { userId: participantId, extra: 1 },
  ]) {
    await request(app)
      .post(path)
      .set('Cookie', cookie)
      .set('Origin', authOrigin)
      .send(body)
      .expect(400)
      .expect(hasError('validation_failed'));
  }
  await request(app)
    .post(`${path}?extra=1`)
    .set('Cookie', cookie)
    .set('Origin', authOrigin)
    .send({ userId: participantId })
    .expect(400)
    .expect(hasError('validation_failed'));

  await request(app)
    .delete(`${path}/bad!id`)
    .set('Cookie', cookie)
    .set('Origin', authOrigin)
    .expect(400)
    .expect(hasError('validation_failed'));
  await request(app)
    .delete(`${path}/${adminId}?extra=1`)
    .set('Cookie', cookie)
    .set('Origin', authOrigin)
    .expect(400)
    .expect(hasError('validation_failed'));
  await request(app)
    .delete(`${path}/${adminId}`)
    .set('Cookie', cookie)
    .set('Origin', authOrigin)
    .send({})
    .expect(400)
    .expect(hasError('validation_failed'));
});

async function createUser(
  userId: string,
  user: Partial<Prisma.UserCreateInput> & Pick<Prisma.UserCreateInput, 'email'>,
) {
  return db.user.create({
    data: { emailVerified: true, name: 'Test User', ...user, id: userId },
  });
}

async function signIn(
  userId: string,
  user: Partial<Prisma.UserCreateInput> & Pick<Prisma.UserCreateInput, 'email'>,
) {
  await createUser(userId, user);
  const { test } = await testAuth.$context;
  const {
    cookies: [cookie],
  } = await test.login({ userId });
  return `${cookie.name}=${cookie.value}`;
}

async function signInMaster() {
  return signIn(masterId, {
    name: 'Master Admin',
    email: 'master@example.com',
    emailVerified: true,
    role: 'participant',
  });
}

function hasError(error: string) {
  return ({ body }: { body: unknown }) => expect(body).toMatchObject({ error });
}
