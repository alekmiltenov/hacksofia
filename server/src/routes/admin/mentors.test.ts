import { randomUUID } from 'node:crypto';
import { betterAuth } from 'better-auth';
import { testUtils } from 'better-auth/plugins';
import request from 'supertest';
import { afterEach, expect, it, vi } from 'vitest';
import { app } from '../../app.js';
import type { Mentor } from '../../generated/prisma/client.js';
import { auth, authOrigin } from '../../lib/auth.js';
import { db } from '../../lib/db.js';
import { hasError } from '../../../test/has-error.js';

const testAuth = betterAuth({ ...auth.options, plugins: [testUtils()] });
const userId = randomUUID();
const mentorInput = { name: 'Admin mentor fixture', expertiseBg: 'TypeScript' };
const path = '/api/admin/mentors';

afterEach(async () => {
  await db.$transaction([
    db.adminLog.deleteMany({ where: { adminId: userId } }),
    db.team.deleteMany({ where: { leaderId: { startsWith: userId } } }),
    db.user.deleteMany({ where: { id: { startsWith: userId } } }),
    db.mentor.deleteMany({ where: { name: mentorInput.name } }),
  ]);
});

it('requires an admin session', async () => {
  const cookie = await signIn('participant');
  await request(app).get(path).expect(401).expect(hasError('not_logged_in'));
  await request(app)
    .get(path)
    .set('Cookie', cookie)
    .expect(403)
    .expect(hasError('forbidden'));
  await request(app)
    .post(path)
    .set('Origin', authOrigin)
    .send(mentorInput)
    .expect(401)
    .expect(hasError('not_logged_in'));
  await write('post', cookie)
    .send(mentorInput)
    .expect(403)
    .expect(hasError('forbidden'));
});

it('requires the site origin on writes', async () => {
  const cookie = await signIn();
  await request(app)
    .post(path)
    .set('Cookie', cookie)
    .send(mentorInput)
    .expect(403)
    .expect(hasError('forbidden'));
  await write('post', cookie)
    .set('Origin', 'https://other.example')
    .send(mentorInput)
    .expect(403)
    .expect(hasError('forbidden'));
});

it('rejects invalid input and returns not found for missing mentors', async () => {
  const cookie = await signIn();
  const invalid = hasError('validation_failed');
  for (const body of [
    { name: mentorInput.name },
    { ...mentorInput, name: ' ' },
    { ...mentorInput, name: 'M' },
    { ...mentorInput, maxTeams: 0 },
    { ...mentorInput, maxTeams: 1.5 },
    { ...mentorInput, photoUrl: 'http://example.com/photo.jpg' },
    { ...mentorInput, photoUrl: 'https://example.com/a\nb.jpg' },
    { ...mentorInput, photoUrl: 'https://example.com/a b.jpg' },
    { ...mentorInput, unexpected: true },
  ]) {
    await write('post', cookie).send(body).expect(400).expect(invalid);
  }
  await request(app)
    .get(path)
    .set('Cookie', cookie)
    .send({})
    .expect(400)
    .expect(invalid);
  await request(app)
    .get(`${path}?all=true`)
    .set('Cookie', cookie)
    .expect(400)
    .expect(invalid);
  const missing = `${path}/missing`;
  await write('patch', cookie, missing).send({}).expect(400).expect(invalid);
  for (const id of ['bad%2Fid', '%ZZ']) {
    await write('patch', cookie, `${path}/${id}`)
      .send({ maxTeams: 2 })
      .expect(400)
      .expect(invalid);
  }
  await write('delete', cookie, missing).send({}).expect(400).expect(invalid);
  await write('patch', cookie, missing)
    .send({ maxTeams: 2 })
    .expect(404)
    .expect(hasError('not_found'));
  await write('delete', cookie, missing)
    .expect(404)
    .expect(hasError('not_found'));
  expect(await db.adminLog.count({ where: { adminId: userId } })).toBe(0);
});

it.each([
  ['name', 100],
  ['company', 100],
  ['expertiseBg', 200],
  ['expertiseEn', 200],
  ['bioBg', 1000],
  ['bioEn', 1000],
  ['contact', 200],
])('limits the mentor %s to %i characters', async (field, limit) => {
  const cookie = await signIn();
  await write('post', cookie)
    .send({ ...mentorInput, [field]: 'Ж'.repeat(limit + 1) })
    .expect(400)
    .expect(hasError('validation_failed'))
    .expect(({ body }: { body: { fields: unknown } }) => {
      expect(body.fields).toEqual({ [field]: 'too_long' });
    });
  expect(await db.mentor.count({ where: { name: mentorInput.name } })).toBe(0);
});

it('counts an emoji as one character when checking the limit', async () => {
  const cookie = await signIn();
  await write('post', cookie)
    .send({ ...mentorInput, company: '🧩'.repeat(100) })
    .expect(201);
});

it('manages hidden and visible mentors, counts assigned teams, and logs all writes', async () => {
  const cookie = await signIn();
  const created = await write('post', cookie)
    .send({ ...mentorInput, company: 'Example', isVisible: false })
    .expect('Cache-Control', 'no-store')
    .expect(201);
  const { mentor } = created.body as { mentor: Mentor };
  expect(mentor).toMatchObject({
    ...mentorInput,
    maxTeams: 1,
    isVisible: false,
  });
  const mentorUrl = `${path}/${mentor.id}`;
  const team = await createTeam('Assigned team', mentor.id);
  await request(app)
    .get(path)
    .set('Cookie', cookie)
    .expect('Cache-Control', 'no-store')
    .expect(200, { mentors: [{ ...mentor, teamCount: 1 }] });
  await request(app).get('/api/mentors').expect(200, { mentors: [] });

  const updated = { ...mentor, company: null, isVisible: true, maxTeams: 2 };
  await write('patch', cookie, mentorUrl)
    .send({ company: null, isVisible: true, maxTeams: 2 })
    .expect(200, { mentor: updated });
  const publicResponse = await request(app).get('/api/mentors').expect(200);
  expect(publicResponse.body).toEqual({
    mentors: [{ ...updated, isVisible: undefined, freeSpots: 1 }],
  });

  await write('delete', cookie, mentorUrl).expect(204);
  expect(
    await db.team.findUniqueOrThrow({ where: { id: team.id } }),
  ).toMatchObject({ mentorId: null });
  await request(app).get('/api/mentors').expect(200, { mentors: [] });
  const entries = await db.adminLog.findMany({
    where: { adminId: userId },
    orderBy: { action: 'asc' },
  });
  const target = { targetType: 'mentor', targetId: mentor.id };
  expect(entries).toMatchObject([
    { ...target, action: 'mentor.create', before: null, after: mentor },
    { ...target, action: 'mentor.delete', before: updated, after: null },
    { ...target, action: 'mentor.update', before: mentor, after: updated },
  ]);
});

it('counts teams after a concurrent assignment releases the mentor lock', async () => {
  const cookie = await signIn();
  const mentor = await db.mentor.create({
    data: { ...mentorInput, maxTeams: 3 },
  });
  await createTeam('First assigned team', mentor.id);
  const team = await createTeam('Second assigned team', null);
  const mentorUrl = `${path}/${mentor.id}`;
  let response: Promise<request.Response> | undefined;
  try {
    await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "Mentor" WHERE id = ${mentor.id} FOR UPDATE`;
      response = write('patch', cookie, mentorUrl).send({ maxTeams: 1 }).then();
      await vi.waitFor(async () => {
        const [{ waiting }] = await db.$queryRaw<{ waiting: number }[]>`
          SELECT count(*)::int AS waiting FROM pg_stat_activity
          WHERE datname = current_database()
            AND query LIKE '%FROM "Mentor" WHERE id =%FOR UPDATE%'
            AND cardinality(pg_blocking_pids(pid)) > 0`;
        expect(waiting).toBe(1);
      });
      await tx.team.update({
        where: { id: team.id },
        data: { mentorId: mentor.id },
      });
    });
  } finally {
    await response;
  }
  const rejected = await response;
  expect(rejected?.status).toBe(409);
  expect(rejected?.body).toMatchObject({ error: 'mentor_full' });
  expect(await db.mentor.findUnique({ where: { id: mentor.id } })).toEqual(
    mentor,
  );
  expect(await db.adminLog.count({ where: { adminId: userId } })).toBe(0);
  await write('patch', cookie, mentorUrl).send({ maxTeams: 2 }).expect(200);
});

it('deletes a mentor shared by two teams concurrently with a member move', async () => {
  const cookie = await signIn();
  const mentor = await db.mentor.create({
    data: { ...mentorInput, maxTeams: 2 },
  });
  const [firstId, secondId] = [randomUUID(), randomUUID()].sort();
  const leaderA = `${userId}-${firstId}`;
  const leaderB = `${userId}-${secondId}`;
  const memberId = `${userId}-member`;
  await db.$transaction([
    db.team.create({
      data: {
        id: secondId,
        name: `Team B ${secondId.slice(0, 8)}`,
        leaderId: leaderB,
        mentorId: mentor.id,
        inviteToken: secondId,
      },
    }),
    db.team.create({
      data: {
        id: firstId,
        name: `Team A ${firstId.slice(0, 8)}`,
        leaderId: leaderA,
        mentorId: mentor.id,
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
    write('delete', cookie, `${path}/${mentor.id}`),
    write('post', cookie, `/api/admin/teams/${firstId}/members`).send({
      userId: memberId,
    }),
  ]);

  expect(delRes.status).toBe(204);
  expect(moveRes.status).toBe(200);
  expect(
    await db.team.findMany({
      where: { id: { in: [firstId, secondId] } },
      select: { mentorId: true },
    }),
  ).toEqual([{ mentorId: null }, { mentorId: null }]);
  expect(
    await db.user.findUniqueOrThrow({
      where: { id: memberId },
      select: { teamId: true },
    }),
  ).toEqual({ teamId: firstId });
});

async function createTeam(name: string, mentorId: string | null) {
  const id = randomUUID();
  const leaderId = `${userId}-${id}`;
  return db.$transaction(async (tx) => {
    const team = await tx.team.create({
      data: { id, name, leaderId, mentorId, inviteToken: id },
    });
    await tx.user.create({
      data: {
        id: leaderId,
        name,
        email: `${leaderId}@example.com`,
        teamId: id,
      },
    });
    return team;
  });
}

async function signIn(role: 'participant' | 'admin' = 'admin') {
  await db.user.create({
    data: {
      id: userId,
      name: 'Mentor admin',
      email: `${userId}@example.com`,
      emailVerified: true,
      role,
    },
  });
  const { test } = await testAuth.$context;
  const {
    cookies: [cookie],
  } = await test.login({ userId });
  return `${cookie.name}=${cookie.value}`;
}

function write(
  method: 'post' | 'patch' | 'delete',
  cookie: string,
  url = path,
) {
  return request(app)
    [method](url)
    .set('Cookie', cookie)
    .set('Origin', authOrigin);
}
