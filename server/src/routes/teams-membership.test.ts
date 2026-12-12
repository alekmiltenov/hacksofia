import { randomUUID } from 'node:crypto';
import { betterAuth } from 'better-auth';
import { testUtils } from 'better-auth/plugins';
import request from 'supertest';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { app } from '../app.js';
import type { Prisma } from '../generated/prisma/client.js';
import { auth, authOrigin } from '../lib/auth.js';
import { db } from '../lib/db.js';

const testAuth = betterAuth({ ...auth.options, plugins: [testUtils()] });
const teamId = randomUUID();
const leaderId = `${teamId}-leader`;
const memberId = `${teamId}-member`;
const outsiderId = `${teamId}-outsider`;
const path = `/api/teams/${teamId}`;

beforeEach(async () => {
  await db.$transaction(async (tx) => {
    await tx.user.createMany({
      data: [leaderId, memberId, outsiderId].map((id) => ({
        id,
        name: id,
        email: `${id}@example.com`,
        role: id === outsiderId ? 'admin' : 'participant',
      })),
    });
    await tx.team.create({
      data: { id: teamId, name: 'Cleanup test', leaderId, inviteToken: teamId },
    });
    await tx.user.updateMany({
      where: { id: { in: [leaderId, memberId] } },
      data: { teamId },
    });
  });
});

afterEach(async () => {
  await db.$transaction([
    db.team.deleteMany({ where: { id: teamId } }),
    db.user.deleteMany({ where: { id: { startsWith: teamId } } }),
  ]);
});

it.each([
  ['post', '/leave'],
  ['delete', ''],
] as const)('validates %s team inputs and origin', async (method, suffix) => {
  const cookie = await login(leaderId);
  const call = (id: string = teamId) =>
    request(app)[method](`/api/teams/${id}${suffix}`);
  const authenticated = (id?: string) =>
    call(id).set('Cookie', cookie).set('Origin', authOrigin);
  await call().expect(401).expect(hasError('not_logged_in'));
  await call().set('Cookie', cookie).expect(403).expect(hasError('forbidden'));
  await authenticated().set('Origin', 'https://other.example').expect(403);
  for (const invalid of [
    authenticated().query({ extra: '1' }),
    authenticated().send({}),
    authenticated().type('text').send('extra'),
    authenticated('%20'),
    authenticated('%ZZ'),
  ]) {
    await invalid.expect(400).expect(hasError('validation_failed'));
  }
  await authenticated(randomUUID()).expect(404).expect(hasError('not_found'));
});

it('allows a member to leave and deletes the team when its lone leader leaves', async () => {
  const [leader, member, outsider] = await Promise.all([
    login(leaderId),
    login(memberId),
    login(outsiderId),
  ]);
  await change('post', `${path}/leave`, outsider)
    .expect(403)
    .expect(hasError('forbidden'));
  await change('post', `${path}/leave`, leader)
    .expect(409)
    .expect(hasError('leader_must_transfer'));
  await change('post', `${path}/leave`, member).expect(204, '');
  await change('post', `${path}/leave`, member).expect(403);
  await request(app)
    .get(path)
    .expect(200)
    .expect(({ body }) => {
      expect(body).toMatchObject({ team: { members: [{ id: leaderId }] } });
    });
  await change('post', `${path}/leave`, leader).expect(204, '');
  await request(app).get(path).expect(404);
  expect(
    await db.user.count({
      where: { teamId: null, id: { in: [leaderId, memberId] } },
    }),
  ).toBe(2);
});

it('allows only the leader to delete the team and clears all memberships', async () => {
  const [leader, member, outsider] = await Promise.all([
    login(leaderId),
    login(memberId),
    login(outsiderId),
  ]);
  for (const cookie of [member, outsider]) {
    await change('delete', path, cookie)
      .expect(403)
      .expect(hasError('forbidden'));
  }
  await change('delete', path, leader).expect(204, '');
  await request(app).get(path).expect(404);
  for (const [id, cookie] of [
    [leaderId, leader],
    [memberId, member],
  ]) {
    await request(app)
      .get('/api/me')
      .set('Cookie', cookie)
      .expect(200)
      .expect(({ body }) => {
        expect(body).toMatchObject({ user: { id }, team: null });
      });
  }
});

it('protects the leader account until other members leave or delete their account', async () => {
  const [leader, member] = await Promise.all([
    login(leaderId),
    login(memberId),
  ]);
  await change('delete', '/api/me', leader)
    .expect(409)
    .expect(hasError('leader_must_transfer'))
    .expect(({ headers }) => {
      expect(headers['set-cookie']).toBeUndefined();
    });
  await request(app)
    .get('/api/me')
    .set('Cookie', leader)
    .expect(200)
    .expect(({ body }) => {
      expect(body).toMatchObject({
        user: { id: leaderId },
        team: { id: teamId },
      });
    });
  await change('delete', '/api/me', member).expect(204, '');
  expect(await db.user.findUnique({ where: { id: memberId } })).toBeNull();
  expect(await db.team.findUnique({ where: { id: teamId } })).toMatchObject({
    leaderId,
  });
  await change('delete', '/api/me', leader).expect(204, '');
  expect(await db.user.findUnique({ where: { id: leaderId } })).toBeNull();
  await request(app).get(path).expect(404);
});

it.each([
  ['delete', ''],
  ['delete', `/members/${memberId}`],
  ['patch', ''],
  ['post', '/leader'],
  ['post', '/leave'],
] as const)(
  'rechecks permissions for %s %s after a concurrent leadership change',
  async (method, suffix) => {
    const isLeave = suffix === '/leave';
    const cookie = await login(isLeave ? memberId : leaderId);
    const response = await changeDuring(
      (tx) =>
        tx.team.update({ where: { id: teamId }, data: { leaderId: memberId } }),
      () => {
        const call = change(method, `${path}${suffix}`, cookie);
        if (method === 'patch') return call.send({ name: 'Renamed' });
        if (suffix === '/leader') return call.send({ userId: memberId });
        return call;
      },
    );
    expect(response).toMatchObject(
      isLeave
        ? { status: 409, body: { error: 'leader_must_transfer' } }
        : { status: 403, body: { error: 'forbidden' } },
    );
    expect(await db.team.findUnique({ where: { id: teamId } })).toMatchObject({
      leaderId: memberId,
      name: 'Cleanup test',
    });
    expect(await db.user.count({ where: { teamId } })).toBe(2);
  },
);

it.each([
  ['post', '/leader'],
  ['delete', `/members/${memberId}`],
] as const)(
  'rechecks the target for %s %s after a concurrent leave',
  async (method, suffix) => {
    const cookie = await login(leaderId);
    const response = await changeDuring(
      async (tx) => {
        await tx.$queryRaw`SELECT id FROM "Team" WHERE id = ${teamId} FOR UPDATE`;
        await tx.user.update({
          where: { id: memberId },
          data: { teamId: null },
        });
      },
      () => {
        const call = change(method, `${path}${suffix}`, cookie);
        return method === 'post' ? call.send({ userId: memberId }) : call;
      },
    );
    expect(response).toMatchObject({
      status: 404,
      body: { error: 'not_found' },
    });
    expect(await db.team.findUnique({ where: { id: teamId } })).toMatchObject({
      leaderId,
    });
    expect(await db.user.count({ where: { teamId } })).toBe(1);
  },
);

it('keeps the leader account when a new member commits before deletion', async () => {
  await db.user.update({ where: { id: memberId }, data: { teamId: null } });
  const cookie = await login(leaderId);
  const response = await changeDuring(
    (tx) => tx.user.update({ where: { id: memberId }, data: { teamId } }),
    () => change('delete', '/api/me', cookie),
  );
  expect(response).toMatchObject({
    status: 409,
    body: { error: 'leader_must_transfer' },
  });
  expect(await db.user.count({ where: { teamId } })).toBe(2);
});

it('rechecks leadership when a teamless account joins and becomes leader during deletion', async () => {
  const cookie = await login(outsiderId);
  const response = await changeDuring(
    async (tx) => {
      await tx.user.update({ where: { id: outsiderId }, data: { teamId } });
      await tx.team.update({
        where: { id: teamId },
        data: { leaderId: outsiderId },
      });
    },
    () => change('delete', '/api/me', cookie),
  );
  expect(response).toMatchObject({
    status: 409,
    body: { error: 'leader_must_transfer' },
  });
  expect(await db.team.findUnique({ where: { id: teamId } })).toMatchObject({
    leaderId: outsiderId,
  });
});

async function changeDuring(
  update: (tx: Prisma.TransactionClient) => Promise<unknown>,
  send: () => request.Test,
) {
  let response: Promise<request.Response> | undefined;
  try {
    await db.$transaction(async (tx) => {
      await update(tx);
      response = send().then((result) => result);
      await expectBlockedWriter(tx);
    });
  } finally {
    await response;
  }
  return response;
}

async function login(userId: string) {
  const { test } = await testAuth.$context;
  const {
    cookies: [session],
  } = await test.login({ userId });
  return `${session.name}=${session.value}`;
}

function change(
  method: 'post' | 'patch' | 'delete',
  url: string,
  cookie: string,
) {
  return request(app)
    [method](url)
    .set('Cookie', cookie)
    .set('Origin', authOrigin);
}

function hasError(error: string) {
  return ({ body }: { body: unknown }) => expect(body).toMatchObject({ error });
}

async function expectBlockedWriter(tx: Prisma.TransactionClient) {
  const [{ pid }] = await tx.$queryRaw<{ pid: number }[]>`
    SELECT pg_backend_pid() AS pid`;
  await vi.waitFor(async () => {
    const [{ waiting }] = await db.$queryRaw<{ waiting: boolean }[]>`
      SELECT EXISTS (SELECT 1 FROM pg_stat_activity
        WHERE ${pid}::int = ANY(pg_blocking_pids(pid))
          AND query LIKE '%FOR UPDATE%') AS waiting`;
    expect(waiting).toBe(true);
  });
}
