import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { afterEach, it } from 'vitest';
import { app } from '../../app.js';
import { Prisma } from '../../generated/prisma/client.js';
import { authOrigin } from '../../lib/auth.js';
import { db } from '../../lib/db.js';
import { hasError } from '../../../test/has-error.js';
import { loginCookie } from '../../../test/login.js';

const adminId = randomUUID();
const otherAdminId = randomUUID();
const adminName = 'Test Admin';
const path = '/api/admin/log';

afterEach(async () => {
  const ids = [adminId, otherAdminId];
  await db.adminLog.deleteMany({ where: { adminId: { in: ids } } });
  await db.user.deleteMany({ where: { id: { in: ids } } });
});

it('rejects a visitor', async () => {
  await request(app)
    .get(path)
    .expect('Cache-Control', 'no-store')
    .expect(401)
    .expect(hasError('not_logged_in'));
});

it.each(['participant', 'admin'] as const)(
  'rejects a plain %s',
  async (role) => {
    const cookie = await signIn(role);
    await request(app)
      .get(path)
      .set('Cookie', cookie)
      .expect(403)
      .expect(hasError('forbidden'));
  },
);

it.each([undefined, 'https://other.example'])(
  'checks origin %s on a non-read method before routing',
  async (origin) => {
    const cookie = await signIn('admin');
    const post = request(app).post(path).set('Cookie', cookie);
    if (origin) post.set('Origin', origin);
    await post.expect(403).expect(hasError('forbidden'));

    await request(app)
      .post(path)
      .set('Cookie', cookie)
      .set('Origin', authOrigin)
      .expect(404)
      .expect(hasError('not_found'));
  },
);

it('accepts HEAD without an Origin header', async () => {
  const cookie = await signIn('master_admin');
  await request(app)
    .head(path)
    .set('Cookie', cookie)
    .expect('Cache-Control', 'no-store')
    .expect(200);
});

it('rejects query parameters and request bodies', async () => {
  const cookie = await signIn('master_admin');
  await request(app)
    .get(`${path}?actor=admin`)
    .set('Cookie', cookie)
    .expect(400)
    .expect(hasError('validation_failed'));
  await request(app)
    .get(path)
    .set('Cookie', cookie)
    .send({})
    .expect(400)
    .expect(hasError('validation_failed'));
});

it('returns all log entries with snapshots and actor names, newest first', async () => {
  const cookie = await signIn('master_admin');
  const newer = await db.adminLog.create({
    data: {
      adminId,
      action: 'update',
      targetType: 'settings',
      targetId: '1',
      before: { bannerBg: null },
      after: { bannerBg: 'HackSofia' },
      createdAt: new Date('2026-12-13T10:00:00Z'),
    },
  });
  const older = await db.adminLog.create({
    data: {
      adminId,
      action: 'create',
      targetType: 'settings',
      targetId: '1',
      after: { bannerBg: null },
      createdAt: new Date('2026-12-12T10:00:00Z'),
    },
  });

  await request(app)
    .get(path)
    .set('Cookie', cookie)
    .expect('Cache-Control', 'no-store')
    .expect(200, {
      entries: [
        { ...newer, adminName, createdAt: newer.createdAt.toISOString() },
        { ...older, adminName, createdAt: older.createdAt.toISOString() },
      ],
    });
});

it('retains the actor id and returns a null name after account deletion', async () => {
  const cookie = await signIn('master_admin');
  await db.user.create({
    data: {
      id: otherAdminId,
      name: 'Former Admin',
      email: `${otherAdminId}@example.com`,
      role: 'admin',
    },
  });
  const entry = await db.adminLog.create({
    data: {
      adminId: otherAdminId,
      action: 'delete',
      targetType: 'sponsor',
      targetId: randomUUID(),
      before: { name: 'Example Sponsor' },
      after: Prisma.JsonNull,
    },
  });
  await db.user.delete({ where: { id: otherAdminId } });

  await request(app)
    .get(path)
    .set('Cookie', cookie)
    .expect(200, {
      entries: [
        { ...entry, adminName: null, createdAt: entry.createdAt.toISOString() },
      ],
    });
});

// The master admin is whoever has MASTER_ADMIN_EMAIL (vitest.config.ts), not a stored role.
async function signIn(role: 'participant' | 'admin' | 'master_admin') {
  const isMaster = role === 'master_admin';
  await db.user.create({
    data: {
      id: adminId,
      name: adminName,
      email: isMaster ? 'master@example.com' : `${adminId}@example.com`,
      emailVerified: true,
      role: isMaster ? 'participant' : role,
    },
  });
  return loginCookie(adminId);
}
