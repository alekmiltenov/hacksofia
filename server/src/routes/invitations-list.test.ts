import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { it, vi } from 'vitest';
import { app } from '../app.js';
import { db } from '../lib/db.js';
import { hasError } from '../../test/has-error.js';
import {
  leaderId,
  otherLeaderId,
  otherTeamId,
  profile,
  requesterId,
  setupJoinRequestTests,
  teamId,
} from '../../test/join-requests.js';
import { loginCookie } from '../../test/login.js';

const path = `/api/teams/${teamId}/invitations`;

setupJoinRequestTests();

it('lists only pending invitations of the team, oldest first, without private fields', async () => {
  const userIds = ['newer', 'accepted', 'declined', 'cancelled'].map(
    (name) => `${teamId}-${name}`,
  );
  const [newerId, ...answeredIds] = userIds;
  await db.user.createMany({
    data: userIds.map((id) => ({
      ...profile,
      id,
      email: `${id}@example.com`,
    })),
  });
  const newer = await db.invitation.create({
    data: { teamId, userId: newerId, createdAt: new Date('2026-12-02') },
  });
  const older = await db.invitation.create({
    data: { teamId, userId: requesterId, createdAt: new Date('2026-12-01') },
  });
  await db.invitation.createMany({
    data: [
      { teamId, userId: answeredIds[0], status: 'accepted' },
      { teamId, userId: answeredIds[1], status: 'declined' },
      { teamId, userId: answeredIds[2], status: 'cancelled' },
      { teamId: otherTeamId, userId: requesterId },
    ],
  });

  // toEqual on the whole body also proves that no private field is returned.
  await request(app)
    .get(path)
    .set('Cookie', await loginCookie(leaderId))
    .expect('Cache-Control', 'no-store')
    .expect(200, {
      invitations: [
        {
          id: older.id,
          createdAt: '2026-12-01T00:00:00.000Z',
          user: { ...profile, id: requesterId, lookingForTeam: true },
        },
        {
          id: newer.id,
          createdAt: '2026-12-02T00:00:00.000Z',
          user: { ...profile, id: newerId, lookingForTeam: true },
        },
      ],
    });
});

it('lets only the current leader list invitations and rejects any input', async () => {
  const memberId = `${teamId}-member`;
  await db.user.create({
    data: {
      ...profile,
      id: memberId,
      email: `${memberId}@example.com`,
      teamId,
    },
  });
  const [leader, member, otherLeader, outsider] = await Promise.all(
    [leaderId, memberId, otherLeaderId, requesterId].map(loginCookie),
  );
  const get = (cookie: string, url = path) =>
    request(app).get(url).set('Cookie', cookie);

  await request(app).get(path).expect(401).expect(hasError('not_logged_in'));
  for (const cookie of [member, otherLeader, outsider]) {
    await get(cookie).expect(403).expect(hasError('forbidden'));
  }
  await get(leader, `/api/teams/${randomUUID()}/invitations`)
    .expect(404)
    .expect(hasError('not_found'));
  await get(leader)
    .query({ extra: '1' })
    .expect(400)
    .expect(hasError('validation_failed'));
  await get(leader).send({}).expect(400).expect(hasError('validation_failed'));
  await get(leader, '/api/teams/%ZZ/invitations')
    .expect(400)
    .expect(hasError('validation_failed'));

  await db.team.update({
    where: { id: teamId },
    data: { leaderId: memberId },
  });
  await get(leader).expect(403).expect(hasError('forbidden'));
  await get(member).expect(200, { invitations: [] });
});

it('reads leader and pending invitations from one snapshot', async () => {
  const leader = await loginCookie(leaderId);
  const runTransaction = db.$transaction.bind(db);
  vi.spyOn(db, '$transaction').mockImplementationOnce(
    (
      fn: Parameters<typeof db.$transaction>[0],
      options?: Parameters<typeof db.$transaction>[1],
    ) => {
      if (typeof fn !== 'function') {
        throw new Error('Expected interactive transaction');
      }
      return runTransaction(async (tx) => {
        const findPending = tx.invitation.findMany.bind(tx.invitation);
        vi.spyOn(tx.invitation, 'findMany').mockImplementationOnce((async (
          args: Parameters<typeof tx.invitation.findMany>[0],
        ) => {
          await db.invitation.create({
            data: { teamId, userId: requesterId },
          });
          return findPending(args);
        }) as unknown as typeof tx.invitation.findMany);
        return fn(tx);
      }, options);
    },
  );

  await request(app)
    .get(path)
    .set('Cookie', leader)
    .expect(200, { invitations: [] });
});
