import { randomUUID } from 'node:crypto';
import { betterAuth } from 'better-auth';
import { testUtils } from 'better-auth/plugins';
import request from 'supertest';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { app } from '../../app.js';
import type { Role } from '../../generated/prisma/client.js';
import { auth, authOrigin } from '../../lib/auth.js';
import { db } from '../../lib/db.js';

const testAuth = betterAuth({ ...auth.options, plugins: [testUtils()] });
const adminId = randomUUID();
const participantId = randomUUID();
const leaderId = randomUUID();
const path = '/api/admin/tracks';

type TrackResponse = {
  track: { id: string; nameBg: string; nameEn: string | null };
};
type Method = 'get' | 'post' | 'patch' | 'delete';

beforeEach(cleanUp);
afterEach(cleanUp);

async function cleanUp() {
  await db.$transaction([
    db.adminLog.deleteMany({
      where: { adminId: { in: [adminId, participantId] } },
    }),
    db.team.deleteMany({ where: { leaderId } }),
    db.track.deleteMany(),
    db.user.deleteMany({
      where: { id: { in: [adminId, participantId, leaderId] } },
    }),
  ]);
}

const endpoints: {
  method: Method;
  url: (id: string) => string;
  body?: object;
}[] = [
  { method: 'get', url: () => path },
  { method: 'post', url: () => path, body: { nameBg: 'AI' } },
  { method: 'patch', url: (id) => `${path}/${id}`, body: { nameBg: 'AI' } },
  { method: 'delete', url: (id) => `${path}/${id}` },
];

it('rejects visitors and participants on all endpoints', async () => {
  const id = randomUUID();
  const participantCookie = await signIn(participantId, 'participant');
  const checks = [
    { cookie: undefined, status: 401, error: 'not_logged_in' },
    { cookie: participantCookie, status: 403, error: 'forbidden' },
  ];
  for (const { cookie, status, error } of checks) {
    for (const ep of endpoints) {
      const req = request(app)[ep.method](ep.url(id));
      if (cookie) req.set('Cookie', cookie);
      if (ep.method !== 'get') req.set('Origin', authOrigin);
      if (ep.body) req.send(ep.body);
      await req
        .expect('Cache-Control', 'no-store')
        .expect(status)
        .expect(hasError(error));
    }
  }
});

it('rejects write requests without a matching Origin', async () => {
  const cookie = await signIn(adminId, 'admin');
  const id = randomUUID();
  for (const origin of [undefined, 'https://other.example']) {
    for (const ep of endpoints.filter((e) => e.method !== 'get')) {
      const req = request(app)[ep.method](ep.url(id)).set('Cookie', cookie);
      if (origin) req.set('Origin', origin);
      if (ep.body) req.send(ep.body);
      await req.expect(403).expect(hasError('forbidden'));
    }
  }
});

it('lists tracks ordered by Bulgarian name and id', async () => {
  const cookie = await signIn(adminId, 'admin');
  await request(app)
    .get(path)
    .set('Cookie', cookie)
    .expect('Cache-Control', 'no-store')
    .expect(200, { tracks: [] });

  const software = await db.track.create({
    data: { nameBg: 'Софтуер', nameEn: 'Software' },
  });
  const ai = await db.track.create({ data: { nameBg: 'Изкуствен интелект' } });
  const hardware = await db.track.create({
    data: { nameBg: 'Хардуер', nameEn: 'Hardware' },
  });

  await request(app)
    .get(path)
    .set('Cookie', cookie)
    .expect(200, {
      tracks: [
        { id: ai.id, nameBg: 'Изкуствен интелект', nameEn: null },
        { id: software.id, nameBg: 'Софтуер', nameEn: 'Software' },
        { id: hardware.id, nameBg: 'Хардуер', nameEn: 'Hardware' },
      ],
    });
});

it('creates a track, logs it, and exposes it on GET /api/tracks', async () => {
  const cookie = await signIn(adminId, 'admin');
  const first = (
    await request(app)
      .post(path)
      .set('Cookie', cookie)
      .set('Origin', authOrigin)
      .send({ nameBg: '  Уеб  ', nameEn: '  Web  ' })
      .expect('Cache-Control', 'no-store')
      .expect(201)
  ).body as TrackResponse;
  expect(first.track.id.length).toBeGreaterThan(0);
  expect(first).toEqual({
    track: { id: first.track.id, nameBg: 'Уеб', nameEn: 'Web' },
  });

  const second = (
    await request(app)
      .post(path)
      .set('Cookie', cookie)
      .set('Origin', authOrigin)
      .send({ nameBg: '🤖'.repeat(60) })
      .expect(201)
  ).body as TrackResponse;
  expect(second.track.id.length).toBeGreaterThan(0);
  expect(second).toEqual({
    track: { id: second.track.id, nameBg: '🤖'.repeat(60), nameEn: null },
  });

  await request(app)
    .get('/api/tracks')
    .expect(200, { tracks: [second.track, first.track] });

  const logs = await db.adminLog.findMany({
    where: { adminId },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
  });
  expect(logs).toMatchObject([
    {
      adminId,
      action: 'track.create',
      targetType: 'track',
      targetId: first.track.id,
      before: null,
      after: first.track,
    },
    {
      adminId,
      action: 'track.create',
      targetType: 'track',
      targetId: second.track.id,
      before: null,
      after: second.track,
    },
  ]);
});

it('updates a track, preserves omitted fields, logs before/after, and reflects on GET /api/tracks', async () => {
  const cookie = await signIn(adminId, 'admin');
  const original = await db.track.create({
    data: { nameBg: 'Игри', nameEn: 'Games' },
  });

  const oneField = (
    await request(app)
      .patch(`${path}/${original.id}`)
      .set('Cookie', cookie)
      .set('Origin', authOrigin)
      .send({ nameBg: '  Гейминг  ' })
      .expect('Cache-Control', 'no-store')
      .expect(200)
  ).body as TrackResponse;
  expect(oneField).toEqual({
    track: { id: original.id, nameBg: 'Гейминг', nameEn: 'Games' },
  });

  const clearedEn = (
    await request(app)
      .patch(`${path}/${original.id}`)
      .set('Cookie', cookie)
      .set('Origin', authOrigin)
      .send({ nameEn: null })
      .expect(200)
  ).body as TrackResponse;
  expect(clearedEn).toEqual({
    track: { id: original.id, nameBg: 'Гейминг', nameEn: null },
  });

  await request(app)
    .get('/api/tracks')
    .expect(200, { tracks: [clearedEn.track] });

  const logs = await db.adminLog.findMany({
    where: { adminId },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
  });
  expect(logs).toMatchObject([
    {
      adminId,
      action: 'track.update',
      targetType: 'track',
      targetId: original.id,
      before: { id: original.id, nameBg: 'Игри', nameEn: 'Games' },
      after: { id: original.id, nameBg: 'Гейминг', nameEn: 'Games' },
    },
    {
      adminId,
      action: 'track.update',
      targetType: 'track',
      targetId: original.id,
      before: { id: original.id, nameBg: 'Гейминг', nameEn: 'Games' },
      after: { id: original.id, nameBg: 'Гейминг', nameEn: null },
    },
  ]);
});

it('deletes a track, clears team.trackId, logs it, and reflects on GET /api/tracks', async () => {
  const cookie = await signIn(adminId, 'admin');
  const track = await db.track.create({
    data: { nameBg: 'Сигурност', nameEn: 'Security' },
  });
  const team = await db.$transaction(async (tx) => {
    await tx.user.create({
      data: {
        id: leaderId,
        email: `leader-${leaderId}@example.com`,
        emailVerified: true,
        name: 'Leader',
      },
    });
    const created = await tx.team.create({
      data: {
        name: `Team-${leaderId.slice(0, 8)}`,
        leaderId,
        trackId: track.id,
        inviteToken: randomUUID(),
      },
    });
    await tx.user.update({
      where: { id: leaderId },
      data: { teamId: created.id },
    });
    return created;
  });

  await request(app)
    .delete(`${path}/${track.id}`)
    .set('Cookie', cookie)
    .set('Origin', authOrigin)
    .expect('Cache-Control', 'no-store')
    .expect(204, '');

  expect(
    (await db.team.findUnique({ where: { id: team.id } }))?.trackId,
  ).toBeNull();
  await request(app).get('/api/tracks').expect(200, { tracks: [] });

  const logs = await db.adminLog.findMany({ where: { adminId } });
  expect(logs).toMatchObject([
    {
      adminId,
      action: 'track.delete',
      targetType: 'track',
      targetId: track.id,
      before: { id: track.id, nameBg: 'Сигурност', nameEn: 'Security' },
      after: null,
    },
  ]);
});

it('serializes competing writes and returns 404 on concurrent delete', async () => {
  const cookie = await signIn(adminId, 'admin');
  const track = await db.track.create({
    data: { nameBg: 'Начален', nameEn: 'Initial' },
  });

  const runWhileLocked = async (
    requests: () => Promise<request.Response>[],
  ) => {
    let pending: Promise<request.Response[]> | undefined;
    try {
      await db.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT id FROM "Track" WHERE id = ${track.id} FOR UPDATE`;
        pending = Promise.all(requests());
        await vi.waitFor(async () => {
          const [{ waiting }] = await db.$queryRaw<{ waiting: number }[]>`
            SELECT count(*)::int AS waiting FROM pg_stat_activity
            WHERE query LIKE '%FROM "Track" WHERE id =%FOR UPDATE%'
              AND cardinality(pg_blocking_pids(pid)) > 0`;
          expect(waiting).toBe(2);
        });
      });
    } finally {
      await pending;
    }
    return (await pending)!;
  };

  const patchResults = await runWhileLocked(() => [
    request(app)
      .patch(`${path}/${track.id}`)
      .set('Cookie', cookie)
      .set('Origin', authOrigin)
      .send({ nameBg: 'Първи' }),
    request(app)
      .patch(`${path}/${track.id}`)
      .set('Cookie', cookie)
      .set('Origin', authOrigin)
      .send({ nameBg: 'Втори' }),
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
      await tx.$queryRaw`SELECT id FROM "Track" WHERE id = ${track.id} FOR UPDATE`;
      pendingPatch = request(app)
        .patch(`${path}/${track.id}`)
        .set('Cookie', cookie)
        .set('Origin', authOrigin)
        .send({ nameBg: 'Трети' })
        .then((res) => res);
      await vi.waitFor(async () => {
        const [{ waiting }] = await db.$queryRaw<{ waiting: number }[]>`
          SELECT count(*)::int AS waiting FROM pg_stat_activity
          WHERE query LIKE '%FROM "Track" WHERE id =%FOR UPDATE%'
            AND cardinality(pg_blocking_pids(pid)) > 0`;
        expect(waiting).toBe(1);
      });
      await tx.track.delete({ where: { id: track.id } });
    });
  } finally {
    await pendingPatch;
  }
  const patchAfterDelete = await pendingPatch!;
  expect(patchAfterDelete.status).toBe(404);
  expect(patchAfterDelete.body).toMatchObject({ error: 'not_found' });
});

it('deletes a track shared by two teams concurrently with a member move', async () => {
  const cookie = await signIn(adminId, 'admin');
  const track = await db.track.create({ data: { nameBg: 'AI' } });
  const [firstId, secondId] = [randomUUID(), randomUUID()].sort();
  const [leaderA, leaderB, memberId] = [
    randomUUID(),
    randomUUID(),
    randomUUID(),
  ];
  try {
    await db.$transaction([
      db.team.create({
        data: {
          id: secondId,
          name: `Team B ${secondId.slice(0, 8)}`,
          leaderId: leaderB,
          trackId: track.id,
          inviteToken: secondId,
        },
      }),
      db.team.create({
        data: {
          id: firstId,
          name: `Team A ${firstId.slice(0, 8)}`,
          leaderId: leaderA,
          trackId: track.id,
          inviteToken: firstId,
        },
      }),
      db.user.createMany({
        data: [
          {
            id: leaderB,
            email: `${leaderB}@example.com`,
            name: 'Leader B',
            teamId: secondId,
          },
          {
            id: leaderA,
            email: `${leaderA}@example.com`,
            name: 'Leader A',
            teamId: firstId,
          },
          {
            id: memberId,
            email: `${memberId}@example.com`,
            name: 'Member',
            teamId: secondId,
          },
        ],
      }),
    ]);

    const [delRes, moveRes] = await Promise.all([
      request(app)
        .delete(`${path}/${track.id}`)
        .set('Cookie', cookie)
        .set('Origin', authOrigin),
      request(app)
        .post(`/api/admin/teams/${firstId}/members`)
        .set('Cookie', cookie)
        .set('Origin', authOrigin)
        .send({ userId: memberId }),
    ]);

    expect(delRes.status).toBe(204);
    expect(moveRes.status).toBe(200);
    expect(
      await db.team.findMany({
        where: { id: { in: [firstId, secondId] } },
        select: { trackId: true },
      }),
    ).toEqual([{ trackId: null }, { trackId: null }]);
    expect(
      await db.user.findUniqueOrThrow({
        where: { id: memberId },
        select: { teamId: true },
      }),
    ).toEqual({ teamId: firstId });
  } finally {
    await db.$transaction([
      db.team.deleteMany({ where: { id: { in: [firstId, secondId] } } }),
      db.user.deleteMany({
        where: { id: { in: [leaderA, leaderB, memberId] } },
      }),
    ]);
  }
});

it('returns 404 for unknown track ids', async () => {
  const cookie = await signIn(adminId, 'admin');
  const unknownId = randomUUID();
  await request(app)
    .patch(`${path}/${unknownId}`)
    .set('Cookie', cookie)
    .set('Origin', authOrigin)
    .send({ nameBg: 'AI' })
    .expect(404)
    .expect(hasError('not_found'));
  await request(app)
    .delete(`${path}/${unknownId}`)
    .set('Cookie', cookie)
    .set('Origin', authOrigin)
    .expect(404)
    .expect(hasError('not_found'));
});

it('validates bodies, query parameters, and empty requests', async () => {
  const cookie = await signIn(adminId, 'admin');
  const track = await db.track.create({ data: { nameBg: 'AI' } });

  const badRequests = [
    request(app).get(`${path}?extra=1`).set('Cookie', cookie),
    request(app).get(path).set('Cookie', cookie).send({ extra: 1 }),
    request(app)
      .delete(`${path}/${track.id}`)
      .set('Cookie', cookie)
      .set('Origin', authOrigin)
      .send({ extra: 1 }),
    ...[
      {},
      { nameBg: '   ' },
      { nameBg: 'А'.repeat(61) },
      { nameBg: 'AI', nameEn: '' },
      { nameBg: 'AI', nameEn: '   ' },
      { nameBg: 'AI', nameEn: 'A'.repeat(61) },
      { nameBg: 'AI\0' },
      { nameBg: 'AI', extra: true },
    ].map((b) =>
      request(app)
        .post(path)
        .set('Cookie', cookie)
        .set('Origin', authOrigin)
        .send(b),
    ),
    ...[
      {},
      { nameBg: null },
      { nameBg: '   ' },
      { nameBg: 'А'.repeat(61) },
      { nameEn: '' },
      { nameEn: 'A'.repeat(61) },
      { extra: true },
    ].map((b) =>
      request(app)
        .patch(`${path}/${track.id}`)
        .set('Cookie', cookie)
        .set('Origin', authOrigin)
        .send(b),
    ),
  ];
  for (const req of badRequests) {
    await req.expect(400).expect(hasError('validation_failed'));
  }
});

async function signIn(id: string, role: Role) {
  await db.user.create({
    data: {
      id,
      email: `${role}-${id}@example.com`,
      emailVerified: true,
      name: role,
      role,
    },
  });
  const { test } = await testAuth.$context;
  const { cookies } = await test.login({ userId: id });
  const [cookie] = cookies;
  return `${cookie.name}=${cookie.value}`;
}

function hasError(error: string) {
  return ({ body }: { body: unknown }) => expect(body).toMatchObject({ error });
}
