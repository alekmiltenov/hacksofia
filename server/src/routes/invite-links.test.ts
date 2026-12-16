import { randomBytes, randomUUID } from 'node:crypto';
import request from 'supertest';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { app } from '../app.js';
import { authOrigin } from '../lib/auth.js';
import { db } from '../lib/db.js';
import { TERMS_VERSION } from '../schemas/profile.js';
import { hasError } from '../../test/has-error.js';
import { loginCookie } from '../../test/login.js';

const teamId = randomUUID();
const otherTeamId = randomUUID();
const inviteToken = randomBytes(32).toString('base64url');
const otherToken = randomBytes(32).toString('base64url');
const users = [
  'leader',
  'other-leader',
  'member',
  'first',
  'second',
  'incomplete',
].map((name) => `${teamId}-${name}`);
const [leaderId, otherLeaderId, memberId, firstId, secondId, incompleteId] =
  users;
const resetPath = `/api/teams/${teamId}/invite-link/reset`;

beforeEach(async () => {
  await db.$transaction(async (tx) => {
    await tx.user.createMany({
      data: users.map((id) => ({
        id,
        email: `${id}@example.com`,
        name: 'Participant Name',
        school: id === incompleteId ? null : 'School Name',
        grade: '10',
        skills: ['backend'],
        tshirtSize: 'M',
        termsVersion: TERMS_VERSION,
        phone: '+359888888888',
      })),
    });
    await tx.team.createMany({
      data: [
        { id: teamId, name: 'Invite link test', leaderId, inviteToken },
        {
          id: otherTeamId,
          name: 'Other invite link test',
          leaderId: otherLeaderId,
          inviteToken: otherToken,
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
  await db.$transaction([
    db.team.deleteMany({ where: { id: { in: [teamId, otherTeamId] } } }),
    db.user.deleteMany({ where: { id: { startsWith: teamId } } }),
  ]);
});

it('requires a session and the site origin for both writes', async () => {
  const leader = await loginCookie(leaderId);
  for (const path of [joinPath(), resetPath]) {
    await post(path, leader)
      .unset('Cookie')
      .expect(401)
      .expect(hasError('not_logged_in'));
    await post(path, leader)
      .unset('Origin')
      .expect(403)
      .expect(hasError('forbidden'));
    for (const invalid of [
      post(path, leader).query({ extra: true }),
      post(path, leader).send({}),
    ]) {
      await invalid.expect(400).expect(hasError('validation_failed'));
    }
  }
  for (const token of ['%ZZ', 'bad%2Ftoken']) {
    await post(joinPath(token), leader)
      .expect(400)
      .expect(hasError('validation_failed'));
  }
  await post(`/api/teams/${randomUUID()}/invite-link/reset`, leader)
    .expect(404)
    .expect(hasError('not_found'));
});

it('rejects unknown tokens, incomplete profiles, and existing membership', async () => {
  for (const [userId, token, status, error] of [
    [firstId, 'unknown-token', 404, 'not_found'],
    [incompleteId, inviteToken, 409, 'profile_incomplete'],
    [memberId, otherToken, 409, 'already_in_team'],
  ] as const) {
    await post(joinPath(token), await loginCookie(userId))
      .expect(status)
      .expect(hasError(error));
  }
});

it('joins the team and cancels all pending items for the caller', async () => {
  const items = [
    { teamId, userId: firstId },
    { teamId: otherTeamId, userId: firstId },
    { teamId, userId: firstId, status: 'accepted' as const },
    { teamId, userId: secondId },
  ];
  await db.joinRequest.createMany({ data: items });
  await db.invitation.createMany({ data: items });
  // An admin put them in this team before and they left without dismissing the notice.
  await db.user.update({
    where: { id: firstId },
    data: { placedInTeamId: teamId },
  });

  const first = await loginCookie(firstId);
  await post(joinPath(), first)
    .expect(200)
    .expect(
      ({
        body,
      }: {
        body: { team: { id: string; members: { id: string }[] } };
      }) => {
        expect(body.team.id).toBe(teamId);
        expect(body.team.members.map(({ id }) => id)).toContain(firstId);
        expect(body.team).not.toHaveProperty('inviteToken');
      },
    );
  expect(await db.user.findUnique({ where: { id: firstId } })).toMatchObject({
    placedInTeamId: null,
  });
  for (const rows of [
    await db.joinRequest.findMany(),
    await db.invitation.findMany(),
  ]) {
    expect(
      rows
        .filter(({ userId }) => userId === firstId)
        .map(({ status }) => status)
        .sort(),
    ).toEqual(['accepted', 'cancelled', 'cancelled']);
    expect(rows.find(({ userId }) => userId === secondId)?.status).toBe(
      'pending',
    );
  }
});

it('gives the last spot to exactly one concurrent join', async () => {
  await db.user.createMany({
    data: ['third', 'fourth'].map((name) => ({
      id: `${teamId}-${name}`,
      email: `${teamId}-${name}@example.com`,
      name,
      teamId,
    })),
  });
  const cookies = await Promise.all([
    loginCookie(firstId),
    loginCookie(secondId),
  ]);
  const results = await Promise.all(
    cookies.map((cookie) => post(joinPath(), cookie)),
  );

  expect(results.map(({ status }) => status).sort()).toEqual([200, 409]);
  expect(results.find(({ status }) => status === 409)?.body).toMatchObject({
    error: 'team_full',
  });
  expect(await db.user.count({ where: { teamId } })).toBe(5);
});

it('gives a participant exactly one membership when they join two teams concurrently', async () => {
  const first = await loginCookie(firstId);
  const results = await Promise.all(
    [inviteToken, otherToken].map((token) => post(joinPath(token), first)),
  );
  expect(results.map(({ status }) => status).sort()).toEqual([200, 409]);
  expect(results.find(({ status }) => status === 409)?.body).toMatchObject({
    error: 'already_in_team',
  });
});

it('lets the leader replace the token and shows the new token to members', async () => {
  const [leader, member, first] = await Promise.all([
    loginCookie(leaderId),
    loginCookie(memberId),
    loginCookie(firstId),
  ]);
  await post(resetPath, member).expect(403).expect(hasError('forbidden'));
  const reset = await post(resetPath, leader)
    .expect('Cache-Control', 'no-store')
    .expect(200);
  const { inviteToken: newToken } = reset.body as { inviteToken: string };
  expect(newToken).toMatch(/^[A-Za-z0-9_-]{43}$/);
  expect(newToken).not.toBe(inviteToken);

  await request(app)
    .get('/api/me')
    .set('Cookie', member)
    .expect(200)
    .expect(({ body }) => {
      expect(body).toMatchObject({ team: { inviteToken: newToken } });
    });
  await request(app)
    .get('/api/me')
    .set('Cookie', first)
    .expect(200)
    .expect(({ body }) => {
      expect(body).toMatchObject({ team: null });
    });
  await post(joinPath(), first).expect(404).expect(hasError('not_found'));
  await post(joinPath(newToken), first).expect(200);
});

function joinPath(token = inviteToken) {
  return `/api/join/${token}`;
}

function post(path: string, cookie: string) {
  return request(app)
    .post(path)
    .set('Cookie', cookie)
    .set('Origin', authOrigin);
}
