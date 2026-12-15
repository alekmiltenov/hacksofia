import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, expect, it, vi } from 'vitest';
import { app } from '../../app.js';
import { authOrigin } from '../../lib/auth.js';
import { db } from '../../lib/db.js';
import { loginCookie } from '../../../test/login.js';

const adminId = randomUUID();
const participantId = randomUUID();
const teamId = randomUUID();
const otherTeamId = randomUUID();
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
    await tx.team.create({
      data: {
        id: otherTeamId,
        name: 'Other results team',
        leaderId: adminId,
        inviteToken: randomUUID(),
      },
    });
    await tx.user.update({
      where: { id: adminId },
      data: { teamId: otherTeamId },
    });
  });
  adminCookie = await loginCookie(adminId);
});

afterEach(async () => {
  await db.result.deleteMany();
  await db.adminLog.deleteMany({ where: { adminId } });
});

afterAll(async () => {
  await db.team.deleteMany({ where: { id: { in: [teamId, otherTeamId] } } });
  await db.user.deleteMany({ where: { id: { in: [adminId, participantId] } } });
});

it('requires an admin session and the site origin on writes', async () => {
  const participantCookie = await loginCookie(participantId);
  const resultPath = `${path}/${randomUUID()}`;
  for (const [method, url] of [
    ['get', path],
    ['post', path],
    ['patch', resultPath],
    ['delete', resultPath],
    ['put', `${path}/order`],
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
  ['place', 0, 'too_low'],
  ['order', 1.5, 'invalid'],
  ['order', 2147483648, 'too_high'],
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
  const edit = {
    awardBg: null,
    awardEn: 'Gold',
    note: 'One\nTwo',
    order: -1,
  };
  const updated = { ...created, ...edit };
  await admin.patch(resultPath).send(edit).expect(200, { result: updated });
  await admin.delete(resultPath).expect(204);
  await admin.get(path).expect(200, { results: [] });

  const logs = await db.adminLog.findMany({
    where: { adminId },
    orderBy: { action: 'asc' },
  });
  expect(logs).toMatchObject(
    [
      { action: 'result.create', before: null, after: created },
      {
        action: 'result.delete',
        before: { ...updated, note: '[text]' },
        after: null,
      },
      {
        action: 'result.update',
        before: created,
        after: { ...updated, note: '[text]' },
      },
    ].map((entry) => ({
      ...entry,
      adminId,
      targetType: 'result',
      targetId: created.id,
    })),
  );
});

it('logs that a note was set, changed or emptied, never what it says', async () => {
  const admin = request
    .agent(app)
    .set('Cookie', adminCookie)
    .set('Origin', authOrigin);
  const created = await admin
    .post(path)
    .send({ teamId, order: 1, note: 'Built by Ana' })
    .expect(201);
  const { result } = created.body as { result: { id: string } };
  const resultPath = `${path}/${result.id}`;
  const note = (text: string | null) =>
    admin.patch(resultPath).send({ note: text }).expect(200);
  await note('Built by Ana');
  await note('Built by Ana and Boris');
  await note(null);
  await note('Built by Ana');
  await admin.delete(resultPath).expect(204);

  const logs = await db.adminLog.findMany({
    where: { adminId },
    orderBy: { createdAt: 'asc' },
  });
  expect(logs.map(({ before, after }) => [before, after])).toMatchObject([
    [null, { note: '[text]' }],
    [{ note: '[text]' }, { note: '[text]' }],
    [{ note: '[text]' }, { note: '[changed text]' }],
    [{ note: '[text]' }, { note: null }],
    [{ note: null }, { note: '[text]' }],
    [{ note: '[text]' }, null],
  ]);
  expect(JSON.stringify(logs)).not.toMatch(/Ana|Boris/);
});

it('sets the order of all results in one change and logs it once', async () => {
  const admin = request
    .agent(app)
    .set('Cookie', adminCookie)
    .set('Origin', authOrigin);
  const first = await db.result.create({ data: { teamId, order: 1 } });
  const second = await db.result.create({
    data: { teamId: otherTeamId, order: 2 },
  });

  await admin
    .put(`${path}/order`)
    .send({ resultIds: [second.id, first.id] })
    .expect(204);
  const results = await db.result.findMany({ orderBy: { order: 'asc' } });
  expect(results).toMatchObject([
    { id: second.id, order: 1 },
    { id: first.id, order: 2 },
  ]);
  expect(await db.adminLog.findMany({ where: { adminId } })).toMatchObject([
    {
      action: 'leaderboard.reorder',
      targetType: 'leaderboard',
      targetId: 'results',
      before: { teamIds: [teamId, otherTeamId] },
      after: { teamIds: [otherTeamId, teamId] },
    },
  ]);
});

it('logs the results of a team with two of them in their old and new order', async () => {
  const admin = request
    .agent(app)
    .set('Cookie', adminCookie)
    .set('Origin', authOrigin);
  const first = await db.result.create({ data: { teamId, order: 1 } });
  const second = await db.result.create({ data: { teamId, order: 2 } });

  await admin
    .put(`${path}/order`)
    .send({ resultIds: [second.id, first.id] })
    .expect(204);
  expect(await db.adminLog.findMany({ where: { adminId } })).toMatchObject([
    {
      before: {
        teamIds: [teamId, teamId],
        resultIds: [first.id, second.id],
      },
      after: {
        teamIds: [teamId, teamId],
        resultIds: [second.id, first.id],
      },
    },
  ]);
});

it('keeps the order when the list is not exactly the current results', async () => {
  const admin = request
    .agent(app)
    .set('Cookie', adminCookie)
    .set('Origin', authOrigin);
  const [first, second] = await Promise.all(
    [1, 2].map((order) => db.result.create({ data: { teamId, order } })),
  );
  const orderPath = `${path}/order`;
  const gone = randomUUID();

  for (const resultIds of [
    [second.id],
    [second.id, first.id, gone],
    [second.id, gone],
  ]) {
    await admin
      .put(orderPath)
      .send({ resultIds })
      .expect(409)
      .expect(({ body }) => {
        expect(body).toMatchObject({ error: 'results_changed' });
      });
  }
  await admin
    .put(orderPath)
    .send({ resultIds: [first.id, first.id] })
    .expect(400);
  await admin
    .put(orderPath)
    .send({ resultIds: ['x'], extra: 1 })
    .expect(400);
  await admin.put(orderPath).send({}).expect(400);
  await admin.put(`${orderPath}?all=true`).send({ resultIds: [] }).expect(400);

  // Another admin deleted one result, then added a new one
  await db.result.delete({ where: { id: second.id } });
  const added = await db.result.create({ data: { teamId, order: 3 } });
  await admin
    .put(orderPath)
    .send({ resultIds: [second.id, first.id] })
    .expect(409);
  await admin
    .put(orderPath)
    .send({ resultIds: [added.id, first.id] })
    .expect(204);

  expect(await db.adminLog.count({ where: { adminId } })).toBe(1);
  const order = await db.result.findMany({ orderBy: { order: 'asc' } });
  expect(order.map(({ id }) => id)).toEqual([added.id, first.id]);
});

it('waits for a running edit of a result, so neither fails', async () => {
  const [first, second] = await Promise.all(
    [1, 2].map((order) => db.result.create({ data: { teamId, order } })),
  );
  let move: Promise<request.Response> | undefined;
  await db.$transaction(async (tx) => {
    // An edit locks its row first, then writes it.
    await tx.$queryRaw`SELECT id FROM "Result" WHERE id = ${first.id} FOR UPDATE`;
    move = request(app)
      .put(`${path}/order`)
      .set('Cookie', adminCookie)
      .set('Origin', authOrigin)
      .send({ resultIds: [second.id, first.id] })
      .then((response) => response);
    await vi.waitFor(async () => {
      const waiting = await tx.$queryRaw`
        SELECT 1 FROM pg_stat_activity
        WHERE datname = current_database()
          AND cardinality(pg_blocking_pids(pid)) > 0`;
      expect(waiting).toHaveLength(1);
    });
    await tx.result.update({ where: { id: first.id }, data: { place: 1 } });
  });

  expect((await move)?.status).toBe(204);
  expect(await db.result.findUnique({ where: { id: first.id } })).toMatchObject(
    { place: 1, order: 2 },
  );
});
