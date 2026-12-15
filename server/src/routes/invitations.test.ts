import { randomUUID } from 'node:crypto';
import { betterAuth } from 'better-auth';
import { testUtils } from 'better-auth/plugins';
import request from 'supertest';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { app } from '../app.js';
import { auth, authOrigin } from '../lib/auth.js';
import { db } from '../lib/db.js';
import { logger } from '../lib/logger.js';
import { joinTeam } from '../services/team-membership.js';

const testAuth = betterAuth({ ...auth.options, plugins: [testUtils()] });
const teamId = randomUUID();
const otherTeamId = randomUUID();
const users = [
  'leader',
  'member',
  'other-leader',
  'invitee',
  'second',
  'incomplete',
].map((name) => `${teamId}-${name}`);
const [leaderId, memberId, otherLeaderId, inviteeId, secondId, incompleteId] =
  users;
const teamName = 'Invitation test';
const invitePath = `/api/teams/${teamId}/invitations`;
const privateFields = ['email', 'phone', 'tshirtSize', 'allergies'];
const send = vi.fn<typeof fetch>();

beforeEach(async () => {
  vi.stubGlobal(
    'fetch',
    send.mockReset().mockResolvedValue(new Response(null, { status: 200 })),
  );
  vi.stubEnv('NODE_ENV', 'production');
  vi.stubEnv('RESEND_API_KEY', 'test-key');
  vi.stubEnv('EMAIL_FROM', 'notifications@example.com');
  await db.$transaction(async (tx) => {
    await tx.user.createMany({
      data: users.map((id) => ({
        id,
        email: `${id}@example.com`,
        name: id === inviteeId ? 'Invitee Name' : 'Participant Name',
        school: id === incompleteId ? null : 'School Name',
        grade: '10',
        skills: ['backend'],
        tshirtSize: 'M',
        allergies: 'Nuts',
        phone: '+359888888888',
        locale: id === leaderId ? 'en' : 'bg',
      })),
    });
    await tx.team.createMany({
      data: [
        { id: teamId, name: teamName, leaderId, inviteToken: teamId },
        {
          id: otherTeamId,
          name: 'Other invitation test',
          leaderId: otherLeaderId,
          inviteToken: otherTeamId,
        },
      ],
    });
    await tx.user.updateMany({
      where: { id: { in: [leaderId, memberId] } },
      data: { teamId },
    });
    await tx.user.update({
      where: { id: otherLeaderId },
      data: { teamId: otherTeamId },
    });
  });
});

afterEach(async () => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  await db.$transaction([
    db.team.deleteMany({ where: { id: { in: [teamId, otherTeamId] } } }),
    db.user.deleteMany({ where: { id: { startsWith: teamId } } }),
  ]);
});

it('requires a session, the site origin, and valid input', async () => {
  const leader = await login(leaderId);
  const { id } = await createInvitation();
  for (const path of answerPaths(id)) {
    await post(path, leader).unset('Cookie').expect(401);
    await post(path, leader).unset('Origin').expect(403);
    await post(path, leader).send({}).expect(400);
    await post(path, leader).query({ extra: true }).expect(400);
  }
  await post(invitePath, leader).unset('Cookie').expect(401);
  await post(invitePath, leader).unset('Origin').expect(403);
  for (const body of [{}, { userId: inviteeId, extra: true }, { userId: '' }]) {
    await post(invitePath, leader)
      .send(body)
      .expect(400)
      .expect(hasError('validation_failed'));
  }
  await post('/api/invitations/%ZZ/accept', leader)
    .expect(400)
    .expect(hasError('validation_failed'));
});

it('lets only the leader invite a teamless user once per pending invitation', async () => {
  const [leader, member, otherLeader] = await Promise.all(
    [leaderId, memberId, otherLeaderId].map(login),
  );
  await invite(member).expect(403).expect(hasError('forbidden'));
  await invite(otherLeader).expect(403).expect(hasError('forbidden'));
  await post(`/api/teams/${randomUUID()}/invitations`, leader)
    .send({ userId: inviteeId })
    .expect(404);
  await invite(leader, 'missing').expect(404).expect(hasError('not_found'));
  await invite(leader, otherLeaderId)
    .expect(409)
    .expect(hasError('already_in_team'));

  const created = await invite(leader).expect(201);
  const { invitation } = created.body as {
    invitation: Record<string, unknown>;
  };
  expect(Object.keys(invitation).sort()).toEqual([
    'createdAt',
    'id',
    'status',
    'teamId',
    'userId',
  ]);
  expect(invitation).toMatchObject({
    teamId,
    userId: inviteeId,
    status: 'pending',
  });
  await invite(leader)
    .expect(409)
    .expect(hasError('invitation_already_pending'));
  const [email] = sentEmails();
  expect(sentEmails()).toHaveLength(1);
  expect(email.to).toEqual([`${inviteeId}@example.com`]);
  expect(email.text).toContain(`Отборът „${teamName}“ те кани`);
  await post(`/api/invitations/${String(invitation.id)}/cancel`, leader);
  await invite(leader).expect(201);
});

it('logs a failed invitation email and still creates the invitation', async () => {
  const warn = vi.spyOn(logger, 'warn');
  send.mockResolvedValueOnce(new Response('provider details', { status: 500 }));
  await invite(await login(leaderId)).expect(201);
  expect(warn).toHaveBeenCalledExactlyOnceWith(
    { teamId },
    'Could not send invitation email',
  );
  expect(await db.invitation.count({ where: { teamId } })).toBe(1);
});

it('lets the invitee accept, joins the team and emails the leader', async () => {
  const { id } = await createInvitation();
  const other = await createInvitation(otherTeamId);
  await db.joinRequest.create({
    data: { teamId: otherTeamId, userId: inviteeId },
  });
  const [leader, invitee] = await Promise.all([leaderId, inviteeId].map(login));
  await accept(id, leader).expect(403).expect(hasError('forbidden'));
  await accept(randomUUID(), invitee).expect(404);

  const accepted = await post(`/api/invitations/${id}/accept/`, invitee).expect(
    200,
  );
  const { team } = accepted.body as {
    team: { id: string; members: { id: string }[] };
  };
  expect(team.id).toBe(teamId);
  expect(team.members.map((member) => member.id)).toContain(inviteeId);
  expectNoPrivateFields(accepted.body);
  expect(
    await db.invitation.findMany({
      where: { id: { in: [id, other.id] } },
      select: { id: true, status: true },
    }),
  ).toEqual(
    expect.arrayContaining([
      { id, status: 'accepted' },
      { id: other.id, status: 'cancelled' },
    ]),
  );
  expect(
    await db.joinRequest.findFirst({ where: { userId: inviteeId } }),
  ).toMatchObject({ status: 'cancelled' });
  expect(sentEmails()).toEqual([
    {
      to: [`${leaderId}@example.com`],
      text: `Invitee Name accepted the invitation and is now on the team “${teamName}”.\n\n${authOrigin}/teams/${teamId}\n\nYou’re getting this email because you have a HackSofia account.`,
    },
  ]);
  await accept(id, invitee)
    .expect(409)
    .expect(hasError('invitation_not_pending'));
  await accept(other.id, invitee)
    .expect(409)
    .expect(hasError('invitation_not_pending'));
});

it('applies the join rules when accepting', async () => {
  const incomplete = await createInvitation(teamId, incompleteId);
  await accept(incomplete.id, await login(incompleteId))
    .expect(409)
    .expect(hasError('profile_incomplete'));

  const { id } = await createInvitation();
  await db.user.update({
    where: { id: secondId },
    data: { teamId: otherTeamId },
  });
  const second = await createInvitation(teamId, secondId);
  await accept(second.id, await login(secondId))
    .expect(409)
    .expect(hasError('already_in_team'));

  await db.user.createMany({
    data: ['third', 'fourth', 'fifth'].map((name) => ({
      id: `${teamId}-${name}`,
      email: `${teamId}-${name}@example.com`,
      name,
      teamId,
    })),
  });
  await accept(id, await login(inviteeId))
    .expect(409)
    .expect(hasError('team_full'));
  expect(await db.invitation.findUnique({ where: { id } })).toMatchObject({
    status: 'pending',
  });
  expect(sentEmails()).toEqual([]);
});

it('lets the invitee decline and emails the leader', async () => {
  const { id } = await createInvitation();
  const [leader, invitee] = await Promise.all([leaderId, inviteeId].map(login));
  await post(`/api/invitations/${id}/decline`, leader).expect(403);
  await post(`/api/invitations/${id}/decline`, invitee).expect(204, '');
  expect(sentEmails()).toEqual([
    {
      to: [`${leaderId}@example.com`],
      text: `Invitee Name declined the invitation to join the team “${teamName}”.\n\n${authOrigin}/teams/${teamId}\n\nYou’re getting this email because you have a HackSofia account.`,
    },
  ]);
  for (const path of answerPaths(id)) {
    await post(path, path.endsWith('cancel') ? leader : invitee)
      .expect(409)
      .expect(hasError('invitation_not_pending'));
  }
  expect(await db.user.findUnique({ where: { id: inviteeId } })).toMatchObject({
    teamId: null,
  });
});

it('lets only the team leader cancel, without email', async () => {
  const { id } = await createInvitation();
  const [leader, member, invitee, otherLeader] = await Promise.all(
    [leaderId, memberId, inviteeId, otherLeaderId].map(login),
  );
  for (const cookie of [member, invitee, otherLeader]) {
    await post(`/api/invitations/${id}/cancel`, cookie)
      .expect(403)
      .expect(hasError('forbidden'));
  }
  await post(`/api/invitations/${id}/cancel`, leader).expect(204, '');
  await accept(id, invitee)
    .expect(409)
    .expect(hasError('invitation_not_pending'));
  expect(sentEmails()).toEqual([]);
});

it.each(['decline', 'cancel'])(
  'rejects %s after a concurrent join cancels the invitation',
  async (action) => {
    const { id } = await createInvitation();
    const cookie = await login(action === 'decline' ? inviteeId : leaderId);
    const {
      promise: answer,
      resolve,
      reject,
    } = Promise.withResolvers<request.Response>();

    await db.$transaction(async (tx) => {
      await joinTeam(tx, otherTeamId, inviteeId);
      const [{ pid }] = await tx.$queryRaw<{ pid: number }[]>`
      SELECT pg_backend_pid() AS pid`;
      void post(`/api/invitations/${id}/${action}`, cookie).then(
        resolve,
        reject,
      );
      await vi.waitFor(async () => {
        const [{ waiting }] = await db.$queryRaw<{ waiting: boolean }[]>`
        SELECT EXISTS (SELECT 1 FROM pg_stat_activity
          WHERE ${pid}::int = ANY(pg_blocking_pids(pid))) AS waiting`;
        expect(waiting).toBe(true);
      });
    });

    const response = await answer;
    expect(response.status).toBe(409);
    hasError('invitation_not_pending')(response);
    expect(await db.invitation.findUnique({ where: { id } })).toMatchObject({
      status: 'cancelled',
    });
    expect(sentEmails()).toEqual([]);
  },
);

it('lists pending invitations and join requests in GET and PATCH /api/me', async () => {
  const { id, createdAt } = await createInvitation();
  await db.invitation.create({
    data: { teamId: otherTeamId, userId: inviteeId, status: 'declined' },
  });
  const { id: requestId, createdAt: requestCreatedAt } =
    await db.joinRequest.create({
      data: { teamId: otherTeamId, userId: inviteeId },
    });
  const cookie = await login(inviteeId);
  const expected = {
    invitations: [
      {
        id,
        createdAt: createdAt.toISOString(),
        team: { id: teamId, name: teamName },
      },
    ],
    joinRequests: [
      {
        id: requestId,
        createdAt: requestCreatedAt.toISOString(),
        team: { id: otherTeamId, name: 'Other invitation test' },
      },
    ],
  };
  const read = await request(app)
    .get('/api/me')
    .set('Cookie', cookie)
    .expect(200);
  const updated = await request(app)
    .patch('/api/me')
    .set('Origin', authOrigin)
    .set('Cookie', cookie)
    .send({ name: 'Updated Name' })
    .expect(200);
  expect(read.body).toMatchObject(expected);
  expect(updated.body).toMatchObject(expected);
});

it('rate-limits invitation creation per user without affecting another user on the same IP', async () => {
  const firstLeaderId = `${teamId}-limit-1`;
  const secondLeaderId = `${teamId}-limit-2`;
  await db.$transaction(async (tx) => {
    await tx.user.createMany({
      data: [firstLeaderId, secondLeaderId].map((id) => ({
        id,
        email: `${id}@example.com`,
        name: 'Leader Name',
        school: 'School Name',
        grade: '10',
        skills: ['backend'],
        tshirtSize: 'M',
        phone: '+359888888888',
      })),
    });
    await tx.team.update({
      where: { id: teamId },
      data: { leaderId: firstLeaderId },
    });
    await tx.team.update({
      where: { id: otherTeamId },
      data: { leaderId: secondLeaderId },
    });
    await tx.user.update({
      where: { id: firstLeaderId },
      data: { teamId },
    });
    await tx.user.update({
      where: { id: secondLeaderId },
      data: { teamId: otherTeamId },
    });
  });
  const [firstLeader, secondLeader] = await Promise.all([
    login(firstLeaderId),
    login(secondLeaderId),
  ]);

  await invite(firstLeader).expect(201);
  for (let count = 1; count < 20; count++) {
    await invite(firstLeader).expect(409);
  }
  await invite(firstLeader)
    .expect(429)
    .expect('Cache-Control', 'no-store')
    .expect('Retry-After', /^\d+$/)
    .expect(hasError('too_many_requests'));
  await post(`/api/teams/${otherTeamId}/invitations`, secondLeader)
    .send({ userId: inviteeId })
    .expect(201);
});

it('rate-limits invitation writes per IP', async () => {
  const initial = await request(app).post(invitePath).expect(401);
  const remaining = Number(
    initial.get('RateLimit')?.match(/remaining=(\d+)/)?.[1],
  );
  expect(remaining).toBeGreaterThan(0);
  for (let count = 0; count < remaining; count++) {
    await request(app).post(invitePath).expect(401);
  }
  await request(app)
    .post(`/api/invitations/${randomUUID()}/accept`)
    .expect(429)
    .expect('Retry-After', /^\d+$/)
    .expect(hasError('too_many_requests'));
});

async function login(userId: string) {
  const { test } = await testAuth.$context;
  const {
    cookies: [session],
  } = await test.login({ userId });
  return `${session.name}=${session.value}`;
}

function createInvitation(team = teamId, userId = inviteeId) {
  return db.invitation.create({ data: { teamId: team, userId } });
}

function answerPaths(id: string) {
  return ['accept', 'decline', 'cancel'].map(
    (answer) => `/api/invitations/${id}/${answer}`,
  );
}

function invite(cookie: string, userId = inviteeId) {
  return post(invitePath, cookie).send({ userId });
}

function accept(id: string, cookie: string) {
  return post(`/api/invitations/${id}/accept`, cookie);
}

function post(path: string, cookie: string) {
  return request(app)
    .post(path)
    .set('Cookie', cookie)
    .set('Origin', authOrigin);
}

function sentEmails() {
  return send.mock.calls.map(([, options]) => {
    if (typeof options?.body !== 'string') {
      throw new Error('Missing Resend payload.');
    }
    const { to, text } = JSON.parse(options.body) as {
      to: string[];
      text: string;
    };
    return { to, text };
  });
}

function expectNoPrivateFields(body: unknown) {
  const json = JSON.stringify(body);
  for (const field of privateFields) {
    expect(json).not.toContain(`"${field}"`);
  }
}

function hasError(error: string) {
  return ({ body }: { body: unknown }) => expect(body).toMatchObject({ error });
}
