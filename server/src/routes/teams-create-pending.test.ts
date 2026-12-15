import request from 'supertest';
import { expect, it } from 'vitest';
import { hasError } from '../../test/has-error.js';
import {
  decision,
  leaderId,
  otherTeamId,
  path,
  post,
  requesterId,
  send,
  setupJoinRequestTests,
  teamId,
} from '../../test/join-requests.js';
import { loginCookie } from '../../test/login.js';
import { app } from '../app.js';
import { db } from '../lib/db.js';

setupJoinRequestTests();

it('cancels the founder’s pending items while keeping previous decisions and other users’ items', async () => {
  const [requester, leader] = await Promise.all([
    loginCookie(requesterId),
    loginCookie(leaderId),
  ]);
  const otherId = `${teamId}-other-requester`;
  await db.user.create({
    data: { id: otherId, email: `${otherId}@example.com`, name: 'Other User' },
  });
  const pendingId = `${teamId}-pending`;
  const items = [
    { id: pendingId, teamId, userId: requesterId, status: 'pending' },
    { teamId: otherTeamId, userId: requesterId, status: 'pending' },
    { teamId, userId: requesterId, status: 'accepted' },
    { teamId, userId: requesterId, status: 'declined' },
    { teamId, userId: otherId, status: 'pending' },
  ] as const;
  const [requests, invitations] = await Promise.all([
    db.joinRequest.createManyAndReturn({ data: [...items] }),
    db.invitation.createManyAndReturn({ data: [...items] }),
  ]);
  await post('/api/teams', requester)
    .send({ name: 'Founder team' })
    .expect(201);
  const { id: createdId } = await db.team.findFirstOrThrow({
    where: { leaderId: requesterId },
    select: { id: true },
  });

  await request(app)
    .get('/api/me')
    .set('Cookie', requester)
    .expect(200)
    .expect(({ body }) => {
      expect(body).toMatchObject({
        team: { id: createdId, leaderId: requesterId },
        joinRequests: [],
        invitations: [],
      });
    });
  await request(app)
    .get(path)
    .set('Cookie', leader)
    .expect(200)
    .expect(({ body }) => {
      expect(body).toMatchObject({
        joinRequests: [{ status: 'pending', user: { id: otherId } }],
      });
    });
  const [savedRequests, savedInvitations] = await Promise.all([
    db.joinRequest.findMany({
      where: { teamId: { in: [teamId, otherTeamId] } },
    }),
    db.invitation.findMany({
      where: { teamId: { in: [teamId, otherTeamId] } },
    }),
  ]);
  for (const [before, after] of [
    [requests, savedRequests],
    [invitations, savedInvitations],
  ]) {
    expect(after).toHaveLength(before.length);
    expect(after).toEqual(
      expect.arrayContaining(
        before.map((item) => ({
          ...item,
          status:
            item.userId === requesterId && item.status === 'pending'
              ? 'cancelled'
              : item.status,
        })),
      ),
    );
  }
  await post(`/api/teams/${createdId}/leave`, requester).expect(204);
  await post(decision(pendingId, 'accept'), leader)
    .expect(409)
    .expect(hasError('request_not_pending'));
  expect(send).not.toHaveBeenCalled();
});

it('rolls back the team, membership and pending items if cancellation fails', async () => {
  const requester = await loginCookie(requesterId);
  const item = { teamId, userId: requesterId };
  const joinRequest = await db.joinRequest.create({ data: item });
  const invitation = await db.invitation.create({ data: item });
  await db.$executeRaw`
    ALTER TABLE "Invitation" ADD CONSTRAINT "test_team_create_cancellation"
    CHECK (status <> 'cancelled') NOT VALID`;
  try {
    await post('/api/teams', requester)
      .send({ name: 'Founder team rollback' })
      .expect(500)
      .expect(hasError('internal_error'));
    expect(await db.team.count({ where: { leaderId: requesterId } })).toBe(0);
    expect(
      await db.user.findUniqueOrThrow({ where: { id: requesterId } }),
    ).toMatchObject({ teamId: null });
    expect(
      await db.joinRequest.findUniqueOrThrow({ where: { id: joinRequest.id } }),
    ).toEqual(joinRequest);
    expect(
      await db.invitation.findUniqueOrThrow({ where: { id: invitation.id } }),
    ).toEqual(invitation);
  } finally {
    await db.$executeRaw`ALTER TABLE "Invitation" DROP CONSTRAINT "test_team_create_cancellation"`;
  }
});
