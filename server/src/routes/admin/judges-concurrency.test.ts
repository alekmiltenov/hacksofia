import { randomUUID } from 'node:crypto';
import { betterAuth } from 'better-auth';
import { testUtils } from 'better-auth/plugins';
import request from 'supertest';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { app } from '../../app.js';
import { auth, authOrigin } from '../../lib/auth.js';
import { db } from '../../lib/db.js';

const testAuth = betterAuth({ ...auth.options, plugins: [testUtils()] });
const adminId = randomUUID();
const path = '/api/admin/judges';

beforeEach(cleanUp);
afterEach(cleanUp);

async function cleanUp() {
  await db.$transaction([
    db.adminLog.deleteMany({ where: { adminId } }),
    db.judge.deleteMany(),
    db.user.deleteMany({ where: { id: adminId } }),
  ]);
}

it('serializes competing writes and returns 404 on concurrent delete', async () => {
  const cookie = await signIn();
  const judge = await db.judge.create({
    data: { name: 'Initial' },
  });

  const runWhileLocked = async (
    requests: () => Promise<request.Response>[],
  ) => {
    let pending: Promise<request.Response[]> | undefined;
    try {
      await db.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT id FROM "Judge" WHERE id = ${judge.id} FOR UPDATE`;
        pending = Promise.all(requests());
        await expectWaiters(2);
      });
    } finally {
      await pending;
    }
    return (await pending)!;
  };

  const patchResults = await runWhileLocked(() => [
    request(app)
      .patch(`${path}/${judge.id}`)
      .set('Cookie', cookie)
      .set('Origin', authOrigin)
      .send({ name: 'First' }),
    request(app)
      .patch(`${path}/${judge.id}`)
      .set('Cookie', cookie)
      .set('Origin', authOrigin)
      .send({ name: 'Second' }),
  ]);
  expect(patchResults.map((r) => r.status)).toEqual([200, 200]);

  const logs = await db.adminLog.findMany({
    where: { adminId },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
  });
  expect(logs).toHaveLength(2);
  expect(logs[1].before).toEqual(logs[0].after);

  let pendingPatch: Promise<request.Response> | undefined;
  try {
    await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "Judge" WHERE id = ${judge.id} FOR UPDATE`;
      pendingPatch = request(app)
        .patch(`${path}/${judge.id}`)
        .set('Cookie', cookie)
        .set('Origin', authOrigin)
        .send({ name: 'Third' })
        .then((res) => res);
      await expectWaiters(1);
      await tx.judge.delete({ where: { id: judge.id } });
    });
  } finally {
    await pendingPatch;
  }
  const patchAfterDelete = await pendingPatch!;
  expect(patchAfterDelete.status).toBe(404);
  expect(patchAfterDelete.body).toMatchObject({ error: 'not_found' });
});

async function expectWaiters(expected: number) {
  await expect
    .poll(async () => {
      const [{ waiting }] = await db.$queryRaw<{ waiting: number }[]>`
        SELECT count(*)::int AS waiting FROM pg_stat_activity
        WHERE query LIKE '%FROM "Judge" WHERE id =%FOR UPDATE%'
          AND cardinality(pg_blocking_pids(pid)) > 0`;
      return waiting;
    })
    .toBe(expected);
}

async function signIn() {
  await db.user.create({
    data: {
      id: adminId,
      email: `admin-${adminId}@example.com`,
      emailVerified: true,
      name: 'Admin',
      role: 'admin',
    },
  });
  const { test } = await testAuth.$context;
  const { cookies } = await test.login({ userId: adminId });
  const [cookie] = cookies;
  return `${cookie.name}=${cookie.value}`;
}
