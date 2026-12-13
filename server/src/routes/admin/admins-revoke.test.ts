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
const ids = [randomUUID(), randomUUID(), randomUUID()];
const [masterId, adminId, participantId] = ids;
const path = '/api/admin/admins';

beforeEach(cleanup);
afterEach(cleanup);

async function cleanup() {
  await db.adminLog.deleteMany({
    where: { OR: [{ adminId: { in: ids } }, { targetId: { in: ids } }] },
  });
  await db.user.deleteMany({ where: { id: { in: ids } } });
}

it('revokes admin, logs admin.revoke, and is idempotent for non-admins', async () => {
  const masterCookie = await signInMaster();
  await createUser(adminId, {
    name: 'Demoted Admin',
    email: `admin-${adminId}@example.com`,
    role: 'admin',
  });
  await createUser(participantId, {
    email: `participant-${participantId}@example.com`,
    role: 'participant',
  });

  await request(app)
    .delete(`${path}/${randomUUID()}`)
    .set('Cookie', masterCookie)
    .set('Origin', authOrigin)
    .expect(404)
    .expect(hasError('not_found'));

  await request(app)
    .delete(`${path}/${adminId}`)
    .set('Cookie', masterCookie)
    .set('Origin', authOrigin)
    .expect('Cache-Control', 'no-store')
    .expect(204);

  // Removing a non-admin is an idempotent 204 with no extra log entry.
  await request(app)
    .delete(`${path}/${adminId}`)
    .set('Cookie', masterCookie)
    .set('Origin', authOrigin)
    .expect(204);
  await request(app)
    .delete(`${path}/${participantId}`)
    .set('Cookie', masterCookie)
    .set('Origin', authOrigin)
    .expect(204);

  const logs = await db.adminLog.findMany({ orderBy: { createdAt: 'asc' } });
  expect(logs).toMatchObject([
    {
      adminId: masterId,
      action: 'admin.revoke',
      targetType: 'user',
      targetId: adminId,
      before: { role: 'admin' },
      after: { role: 'participant' },
    },
  ]);
});

it('removes admin access on an existing session immediately after demotion', async () => {
  const masterCookie = await signInMaster();
  const targetCookie = await signIn(adminId, {
    name: 'Demoted Admin',
    email: `admin-${adminId}@example.com`,
    role: 'admin',
  });

  await request(app)
    .get('/api/admin/settings')
    .set('Cookie', targetCookie)
    .expect(200);

  await request(app)
    .delete(`${path}/${adminId}`)
    .set('Cookie', masterCookie)
    .set('Origin', authOrigin)
    .expect(204);

  await request(app)
    .get('/api/admin/settings')
    .set('Cookie', targetCookie)
    .expect(403)
    .expect(hasError('forbidden'));

  await request(app)
    .get('/api/me')
    .set('Cookie', targetCookie)
    .expect(200)
    .expect(({ body }) => {
      expect(body).toMatchObject({
        user: { id: adminId, role: 'participant' },
      });
    });
});

it('protects the verified master admin from demotion regardless of stored role', async () => {
  const masterCookie = await signInMaster();

  await request(app)
    .delete(`${path}/${masterId}`)
    .set('Cookie', masterCookie)
    .set('Origin', authOrigin)
    .expect(403)
    .expect(hasError('forbidden'));

  await db.user.update({ where: { id: masterId }, data: { role: 'admin' } });
  await request(app)
    .delete(`${path}/${masterId}`)
    .set('Cookie', masterCookie)
    .set('Origin', authOrigin)
    .expect(403)
    .expect(hasError('forbidden'));

  expect(await db.adminLog.count()).toBe(0);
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
