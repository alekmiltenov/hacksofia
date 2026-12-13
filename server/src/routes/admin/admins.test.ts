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

it('lists the verified master admin and stored admins once each with id, name, and email', async () => {
  const cookie = await signInMaster();
  const admin = await createUser(adminId, {
    name: 'Second Admin',
    email: `admin-${adminId}@example.com`,
    role: 'admin',
  });
  await createUser(participantId, {
    name: 'Regular Participant',
    email: `participant-${participantId}@example.com`,
    role: 'participant',
    phone: '+359888123456',
    tshirtSize: 'M',
  });

  const expected = {
    admins: [
      { id: masterId, name: 'Master Admin', email: 'master@example.com' },
      { id: admin.id, name: admin.name, email: admin.email },
    ],
  };

  await request(app)
    .get(path)
    .set('Cookie', cookie)
    .expect('Cache-Control', 'no-store')
    .expect(200, expected);

  // If the master admin also has role='admin' in DB, they still appear only once.
  await db.user.update({ where: { id: masterId }, data: { role: 'admin' } });
  await request(app).get(path).set('Cookie', cookie).expect(200, expected);
});

it('grants admin, logs admin.grant, and is idempotent for existing admins and verified master', async () => {
  const cookie = await signInMaster();
  const participant = await createUser(participantId, {
    name: 'New Admin',
    email: `participant-${participantId}@example.com`,
    role: 'participant',
  });

  await request(app)
    .post(path)
    .set('Cookie', cookie)
    .set('Origin', authOrigin)
    .send({ userId: randomUUID() })
    .expect(404)
    .expect(hasError('not_found'));

  await request(app)
    .post(path)
    .set('Cookie', cookie)
    .set('Origin', authOrigin)
    .send({ userId: participantId })
    .expect('Cache-Control', 'no-store')
    .expect(200, {
      admin: {
        id: participant.id,
        name: participant.name,
        email: participant.email,
      },
    });

  // Repeating the grant is an idempotent success with no extra log entry.
  await request(app)
    .post(path)
    .set('Cookie', cookie)
    .set('Origin', authOrigin)
    .send({ userId: participantId })
    .expect(200, {
      admin: {
        id: participant.id,
        name: participant.name,
        email: participant.email,
      },
    });

  // Granting to the verified master admin is idempotent without changing DB role or logging.
  await request(app)
    .post(path)
    .set('Cookie', cookie)
    .set('Origin', authOrigin)
    .send({ userId: masterId })
    .expect(200, {
      admin: {
        id: masterId,
        name: 'Master Admin',
        email: 'master@example.com',
      },
    });

  const masterRow = await db.user.findUniqueOrThrow({
    where: { id: masterId },
  });
  expect(masterRow.role).toBe('participant');

  const logs = await db.adminLog.findMany({ orderBy: { createdAt: 'asc' } });
  expect(logs).toMatchObject([
    {
      adminId: masterId,
      action: 'admin.grant',
      targetType: 'user',
      targetId: participantId,
      before: { role: 'participant' },
      after: { role: 'admin' },
    },
  ]);
});

it('revokes admin, logs admin.revoke, removes admin access on existing session, and protects master', async () => {
  const masterCookie = await signInMaster();
  const targetCookie = await signIn(adminId, {
    name: 'Demoted Admin',
    email: `admin-${adminId}@example.com`,
    role: 'admin',
  });
  await createUser(participantId, {
    email: `participant-${participantId}@example.com`,
    role: 'participant',
  });

  await request(app)
    .get('/api/admin/settings')
    .set('Cookie', targetCookie)
    .expect(200);

  await request(app)
    .delete(`${path}/${randomUUID()}`)
    .set('Cookie', masterCookie)
    .set('Origin', authOrigin)
    .expect(404)
    .expect(hasError('not_found'));

  await request(app)
    .delete(`${path}/${masterId}`)
    .set('Cookie', masterCookie)
    .set('Origin', authOrigin)
    .expect(403)
    .expect(hasError('forbidden'));

  await request(app)
    .delete(`${path}/${adminId}`)
    .set('Cookie', masterCookie)
    .set('Origin', authOrigin)
    .expect('Cache-Control', 'no-store')
    .expect(204);

  // Demoted admin loses admin access immediately on their existing session.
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

  // Master protection also applies when the verified master row has role='admin' in DB.
  await db.user.update({ where: { id: masterId }, data: { role: 'admin' } });
  await request(app)
    .delete(`${path}/${masterId}`)
    .set('Cookie', masterCookie)
    .set('Origin', authOrigin)
    .expect(403)
    .expect(hasError('forbidden'));
  expect(await db.adminLog.count()).toBe(1);
});

it('rolls back the role change if writing the admin log fails', async () => {
  const cookie = await signInMaster();
  await createUser(participantId, {
    email: `participant-${participantId}@example.com`,
    role: 'participant',
  });

  await db.$executeRaw`
    CREATE FUNCTION fail_admins_log() RETURNS trigger LANGUAGE plpgsql AS
    $$ BEGIN RAISE EXCEPTION 'admin log failure'; END $$`;
  await db.$executeRaw`
    CREATE TRIGGER fail_admins_log BEFORE INSERT ON "AdminLog"
    FOR EACH ROW EXECUTE FUNCTION fail_admins_log()`;
  try {
    await request(app)
      .post(path)
      .set('Cookie', cookie)
      .set('Origin', authOrigin)
      .send({ userId: participantId })
      .expect(500)
      .expect(hasError('internal_error'));
  } finally {
    await db.$executeRaw`DROP TRIGGER fail_admins_log ON "AdminLog"`;
    await db.$executeRaw`DROP FUNCTION fail_admins_log()`;
  }

  const target = await db.user.findUniqueOrThrow({
    where: { id: participantId },
  });
  expect(target.role).toBe('participant');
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
