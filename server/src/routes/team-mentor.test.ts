import { randomUUID } from 'node:crypto';
import { betterAuth } from 'better-auth';
import { testUtils } from 'better-auth/plugins';
import request from 'supertest';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { app } from '../app.js';
import { auth, authOrigin } from '../lib/auth.js';
import { db } from '../lib/db.js';

const testAuth = betterAuth({ ...auth.options, plugins: [testUtils()] });
const teamId = randomUUID();
const otherTeamId = randomUUID();
const leaderId = `${teamId}-leader`;
const memberId = `${teamId}-member`;
const otherLeaderId = `${otherTeamId}-leader`;
const userIds = [leaderId, memberId, otherLeaderId];
const teams = [
  { id: teamId, name: 'Mentor selection team', leaderId },
  {
    id: otherTeamId,
    name: 'Other mentor selection team',
    leaderId: otherLeaderId,
  },
];
const mentor = {
  id: randomUUID(),
  name: 'Mentor',
  company: null,
  expertiseBg: 'TypeScript',
  expertiseEn: 'Web development',
  contact: 'Discord: @mentor',
  photoUrl: 'https://example.com/mentor.jpg',
};
const path = `/api/teams/${teamId}/mentor`;
let leaderCookie: string;

beforeEach(async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockRejectedValue(new Error('Unexpected provider request')),
  );
  await db.$transaction([
    db.user.createMany({
      data: userIds.map((id) => ({
        id,
        name: 'Participant',
        email: `${id}@example.com`,
      })),
    }),
    db.team.createMany({
      data: teams.map((team) => ({ ...team, inviteToken: team.id })),
    }),
    db.user.updateMany({
      where: { id: { in: [leaderId, memberId] } },
      data: { teamId },
    }),
    db.user.update({
      where: { id: otherLeaderId },
      data: { teamId: otherTeamId },
    }),
    db.mentor.create({ data: { ...mentor, bioBg: 'Bio' } }),
    db.settings.create({ data: { mentorSelectionOpensAt: new Date(0) } }),
  ]);
  leaderCookie = await login(leaderId);
});

afterEach(async () => {
  vi.unstubAllGlobals();
  await db.$transaction([
    db.team.deleteMany({ where: { id: { in: [teamId, otherTeamId] } } }),
    db.user.deleteMany({ where: { id: { in: userIds } } }),
    db.mentor.deleteMany({ where: { id: mentor.id } }),
    db.track.deleteMany({ where: { id: teamId } }),
    db.settings.deleteMany({ where: { id: 1 } }),
  ]);
});

it('publishes the selected mentor, preserves the track and project, and uses one spot', async () => {
  const track = await db.track.create({ data: { id: teamId, nameBg: 'Web' } });
  await db.team.update({
    where: { id: teamId },
    data: { trackId: track.id, projectTitle: 'Project' },
  });
  const before = await request(app).get(`/api/teams/${teamId}`).expect(200);
  expect(before.body).toMatchObject({
    team: { mentor: null, track, project: { title: 'Project' } },
  });
  const available = await request(app).get('/api/mentors').expect(200);
  expect(available.body).toMatchObject({
    mentors: [{ id: mentor.id, freeSpots: 1 }],
  });

  const selected = await pick(leaderCookie).expect(200);
  const previous = before.body as { team: object };
  const expected = { ...previous.team, mentor };
  expect(selected.body).toEqual({ team: expected });
  await request(app)
    .get(`/api/teams/${teamId}`)
    .expect(200, { team: expected });
  const list = await request(app).get('/api/teams').expect(200);
  const { teams } = list.body as { teams: { id: string }[] };
  expect(teams.find(({ id }) => id === teamId)).toEqual(expected);
  const remaining = await request(app).get('/api/mentors').expect(200);
  expect(remaining.body).toMatchObject({
    mentors: [{ id: mentor.id, freeSpots: 0 }],
  });

  await pick(leaderCookie)
    .expect(409)
    .expect(hasError('mentor_already_chosen'));
  await pick(await login(otherLeaderId), otherTeamId)
    .expect(409)
    .expect(hasError('mentor_full'));
});

it('requires a valid session, the site origin, and the team leader', async () => {
  await request(app)
    .post(path)
    .send({ mentorId: mentor.id })
    .expect(401)
    .expect(hasError('not_logged_in'));
  await request(app)
    .post(path)
    .set('Cookie', leaderCookie)
    .send({ mentorId: mentor.id })
    .expect(403)
    .expect(hasError('forbidden'));
  await pick(await login(memberId))
    .expect(403)
    .expect(hasError('forbidden'));
  await pick(await login(otherLeaderId))
    .expect(403)
    .expect(hasError('forbidden'));
});

it('rejects invalid IDs, unknown fields, and query parameters', async () => {
  const invalid = hasError('validation_failed');
  for (const body of [
    {},
    { mentorId: 'invalid/id' },
    { mentorId: mentor.id, extra: true },
  ]) {
    await post(leaderCookie).send(body).expect(400).expect(invalid);
  }
  await pick(leaderCookie, 'invalid%2Fid').expect(400).expect(invalid);
  await post(leaderCookie, `${path}?extra=true`)
    .send({ mentorId: mentor.id })
    .expect(400)
    .expect(invalid);
});

it.each([null, new Date('2999-01-01T00:00:00Z')])(
  'rejects selection when opening is %s',
  async (mentorSelectionOpensAt) => {
    await db.settings.update({
      where: { id: 1 },
      data: { mentorSelectionOpensAt },
    });
    await pick(leaderCookie)
      .expect(409)
      .expect(hasError('mentor_selection_closed'));
  },
);

it('rejects selection without a settings row', async () => {
  await db.settings.delete({ where: { id: 1 } });
  await pick(leaderCookie)
    .expect(409)
    .expect(hasError('mentor_selection_closed'));
});

it('returns not found for an unknown team or an unknown or hidden mentor', async () => {
  await pick(leaderCookie, 'missing-team')
    .expect(404)
    .expect(hasError('not_found'));
  await pick(leaderCookie, teamId, 'missing-mentor')
    .expect(404)
    .expect(hasError('not_found'));
  await db.mentor.update({
    where: { id: mentor.id },
    data: { isVisible: false },
  });
  await pick(leaderCookie).expect(404).expect(hasError('not_found'));
});

it('lets exactly one leader take the last spot when both are waiting for it', async () => {
  const otherCookie = await login(otherLeaderId);
  let responses: Promise<request.Response[]> | undefined;
  try {
    await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "Mentor" WHERE id = ${mentor.id} FOR UPDATE`;
      responses = Promise.all([
        pick(leaderCookie),
        pick(otherCookie, otherTeamId),
      ]);
      await vi.waitFor(async () => {
        const [{ waiting }] = await db.$queryRaw<{ waiting: number }[]>`
          SELECT count(*)::int AS waiting FROM pg_stat_activity
          WHERE datname = current_database()
            AND query LIKE '%FROM "Mentor" WHERE id =%FOR UPDATE%'
            AND cardinality(pg_blocking_pids(pid)) > 0`;
        expect(waiting).toBe(2);
      });
    });
  } finally {
    await responses;
  }
  const results = await responses;
  expect(results?.map(({ status }) => status).sort()).toEqual([200, 409]);
  expect(results?.find(({ status }) => status === 409)?.body).toMatchObject({
    error: 'mentor_full',
  });
  expect(await db.team.count({ where: { mentorId: mentor.id } })).toBe(1);
});

function pick(
  cookie: string,
  id: string = teamId,
  mentorId: string = mentor.id,
) {
  return post(cookie, `/api/teams/${id}/mentor`).send({ mentorId });
}

function post(cookie: string, url = path) {
  return request(app).post(url).set('Cookie', cookie).set('Origin', authOrigin);
}

async function login(userId: string) {
  const { test } = await testAuth.$context;
  const {
    cookies: [session],
  } = await test.login({ userId });
  return `${session.name}=${session.value}`;
}

function hasError(error: string) {
  return ({ body }: { body: unknown }) => expect(body).toMatchObject({ error });
}
