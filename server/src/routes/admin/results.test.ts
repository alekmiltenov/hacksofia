import { randomUUID } from 'node:crypto';
import { betterAuth } from 'better-auth';
import { testUtils } from 'better-auth/plugins';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, expect, it } from 'vitest';
import { app } from '../../app.js';
import { auth, authOrigin } from '../../lib/auth.js';
import { db } from '../../lib/db.js';

const testAuth = betterAuth({ ...auth.options, plugins: [testUtils()] });
const adminId = randomUUID();
const participantId = randomUUID();
const teamId = randomUUID();
const resultInput = { teamId, place: 1, awardBg: 'Gold', order: 2 };
const path = '/api/admin/results';
let adminCookie: string;

beforeAll(async () => {
  await db.user.create({
    data: {
      id: adminId,
      email: `${adminId}@example.com`,
      name: 'Organizer',
      role: 'admin',
    },
  });
  await db.user.create({
    data: {
      id: participantId,
      email: `${participantId}@example.com`,
      name: 'Participant',
    },
  });
  await db.$transaction(async (tx) => {
    await tx.team.create({
      data: {
        id: teamId,
        name: 'Results team',
        leaderId: participantId,
        inviteToken: randomUUID(),
      },
    });
    await tx.user.update({ where: { id: participantId }, data: { teamId } });
  });
  adminCookie = await sessionCookie(adminId);
});

afterEach(async () => {
  await db.result.deleteMany({ where: { teamId } });
  await db.adminLog.deleteMany({ where: { adminId } });
});

afterAll(async () => {
  await db.team.deleteMany({ where: { id: teamId } });
  await db.user.deleteMany({ where: { id: { in: [adminId, participantId] } } });
});

it('requires an admin session and the site origin on writes', async () => {
  const participantCookie = await sessionCookie(participantId);
  const resultPath = `${path}/${randomUUID()}`;
  for (const [method, url] of [
    ['get', path],
    ['post', path],
    ['patch', resultPath],
    ['delete', resultPath],
  ] as const) {
    await request(app)
      [method](url)
      .expect(401)
      .expect(({ body }) => {
        expect(body).toMatchObject({ error: 'not_logged_in' });
      });
    await request(app)
      [method](url)
      .set('Cookie', participantCookie)
      .set('Origin', authOrigin)
      .expect(403)
      .expect(({ body }) => {
        expect(body).toMatchObject({ error: 'forbidden' });
      });
  }
  await request(app)
    .post(path)
    .set('Cookie', adminCookie)
    .send(resultInput)
    .expect(403);
});

it.each([
  ['teamId', randomUUID(), 'invalid'],
  ['place', 0, 'too_short'],
  ['order', 1.5, 'invalid'],
  ['order', 2147483648, 'too_long'],
  ['awardBg', '', 'too_short'],
  ['awardBg', '   ', 'too_short'],
  ['awardBg', 'a'.repeat(101), 'too_long'],
  ['awardEn', '', 'too_short'],
  ['awardEn', 'a'.repeat(101), 'too_long'],
  ['note', '   ', 'too_short'],
  ['note', 'a'.repeat(301), 'too_long'],
  ['note', 'a\0b', 'invalid'],
  ['extra', true, 'unknown_field'],
])('rejects invalid %s (%s)', async (field, value, code) => {
  await request(app)
    .post(path)
    .set('Cookie', adminCookie)
    .set('Origin', authOrigin)
    .send({ ...resultInput, [field]: value })
    .expect(400)
    .expect(({ body }) => {
      expect(body).toMatchObject({
        error: 'validation_failed',
        fields: { [field]: code },
      });
    });
  expect(await db.adminLog.count({ where: { adminId } })).toBe(0);
});

it('validates parameters, queries and bodies and returns 404 for a missing result', async () => {
  const admin = request
    .agent(app)
    .set('Cookie', adminCookie)
    .set('Origin', authOrigin);
  await admin.get(`${path}?all=true`).expect(400);
  await admin.get(path).send({}).expect(400);
  await admin.patch(`${path}/%20`).send({ order: 1 }).expect(400);
  const resultPath = `${path}/${randomUUID()}`;
  await admin.patch(resultPath).send({}).expect(400);
  await admin.delete(resultPath).send({}).expect(400);
  await admin
    .patch(resultPath)
    .send({ order: 1 })
    .expect(404)
    .expect(({ body }) => {
      expect(body).toMatchObject({ error: 'not_found' });
    });
  await admin
    .delete(resultPath)
    .expect(404)
    .expect(({ body }) => {
      expect(body).toMatchObject({ error: 'not_found' });
    });
  expect(await db.adminLog.count({ where: { adminId } })).toBe(0);
});

it('lists drafts, edits and deletes results, and stores each audit snapshot', async () => {
  const admin = request
    .agent(app)
    .set('Cookie', adminCookie)
    .set('Origin', authOrigin);
  await admin.get(path).expect(200, { results: [] });
  const response = await admin.post(path).send(resultInput).expect(201);
  const [created] = await db.result.findMany({ where: { teamId } });
  expect(response.body).toEqual({ result: created });
  expect(created).toMatchObject({ ...resultInput, awardEn: null, note: null });
  await admin
    .get(path)
    .expect('Cache-Control', 'no-store')
    .expect(200, { results: [created] });

  const resultPath = `${path}/${created.id}`;
  await admin
    .patch(resultPath)
    .send({ teamId: randomUUID() })
    .expect(400)
    .expect(({ body }) => {
      expect(body).toMatchObject({
        error: 'validation_failed',
        fields: { teamId: 'invalid' },
      });
    });
  const updated = { ...created, awardBg: null, awardEn: 'Gold', order: -1 };
  await admin
    .patch(resultPath)
    .send({ awardBg: null, awardEn: 'Gold', order: -1 })
    .expect(200, { result: updated });
  await admin.delete(resultPath).expect(204);
  await admin.get(path).expect(200, { results: [] });

  const logs = await db.adminLog.findMany({
    where: { adminId },
    orderBy: { action: 'asc' },
  });
  expect(logs).toMatchObject(
    [
      { action: 'result.create', before: null, after: created },
      { action: 'result.delete', before: updated, after: null },
      { action: 'result.update', before: created, after: updated },
    ].map((entry) => ({
      ...entry,
      adminId,
      targetType: 'result',
      targetId: created.id,
    })),
  );
});

async function sessionCookie(userId: string) {
  const { test } = await testAuth.$context;
  const {
    cookies: [cookie],
  } = await test.login({ userId });
  return `${cookie.name}=${cookie.value}`;
}
