import { afterEach, expect, it, vi } from 'vitest';
import {
  adminId,
  candidateId,
  leaderId,
  memberId,
  setupAdminTeams,
  teamId,
  teamName,
  teamPath,
  teamsPath,
  write,
} from '../../../test/admin-teams.js';
import { hasError } from '../../../test/has-error.js';
import { db } from '../../lib/db.js';
import * as email from '../../lib/email.js';

const membersPath = `${teamPath}/members`;
const memberPath = `${membersPath}/${memberId}`;
const otherTeamId = `${teamId}-other`;
const otherMembersPath = `${teamsPath}/${otherTeamId}/members`;
const extraIds = [`${teamId}-extra-1`, `${teamId}-extra-2`];
const logQuery = { where: { adminId } };

setupAdminTeams();
afterEach(async () => {
  vi.restoreAllMocks();
  await db.user.deleteMany({
    where: { id: { startsWith: `${teamId}-extra` } },
  });
});

it('adds a teamless user and cancels pending requests and invitations', async () => {
  const pending = { teamId, userId: candidateId };
  await db.joinRequest.create({ data: pending });
  await db.invitation.create({ data: pending });
  const response = await write('post', membersPath)
    .send({ userId: candidateId })
    .expect('Cache-Control', 'no-store')
    .expect(200);
  const { team } = response.body as {
    team: { id: string; members: { id: string }[] };
  };
  expect(team.id).toBe(teamId);
  expect(team.members.find(({ id }) => id === candidateId)).toMatchObject({
    lookingForTeam: false,
  });
  expect(await db.joinRequest.findFirst({ where: pending })).toMatchObject({
    status: 'cancelled',
  });
  expect(await db.invitation.findFirst({ where: pending })).toMatchObject({
    status: 'cancelled',
  });
});

it('moves a member to another team and records both team IDs', async () => {
  await createOtherTeam(candidateId);
  await write('post', otherMembersPath).send({ userId: memberId }).expect(200);
  expect(await db.user.findUnique({ where: { id: memberId } })).toMatchObject({
    teamId: otherTeamId,
    placedInTeamId: otherTeamId,
  });
  expect(await db.team.findUnique({ where: { id: teamId } })).toMatchObject({
    leaderId,
  });
  expect(await db.adminLog.findMany(logQuery)).toMatchObject([
    {
      adminId,
      action: 'team.member_add',
      targetType: 'team',
      targetId: otherTeamId,
      before: { userId: memberId, teamId },
      after: { userId: memberId, teamId: otherTeamId },
    },
  ]);
});

it('deletes the previous team and cleans up its pending items when moving a solo leader', async () => {
  await createOtherTeam(candidateId);
  const pending = { teamId: otherTeamId, userId: adminId };
  await db.joinRequest.create({ data: pending });
  await db.invitation.create({ data: pending });
  await write('post', membersPath)
    .send({ userId: candidateId, deletesTeam: true })
    .expect(200);
  expect(await db.team.findUnique({ where: { id: otherTeamId } })).toBeNull();
  expect(await db.joinRequest.count({ where: pending })).toBe(0);
  expect(await db.invitation.count({ where: pending })).toBe(0);
  expect(
    await db.user.findUnique({ where: { id: candidateId } }),
  ).toMatchObject({ teamId });
  const logs = await db.adminLog.findMany(logQuery);
  expect(logs).toHaveLength(2);
  expect(logs).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        adminId,
        action: 'team.delete',
        targetType: 'team',
        targetId: otherTeamId,
        before: {
          id: otherTeamId,
          name: 'Other admin team',
          leaderId: candidateId,
          memberIds: [candidateId],
          trackId: null,
          mentorId: null,
          stack: [],
          openRoles: [],
          targetSize: null,
          project: {
            title: null,
            description: null,
            repoUrl: null,
            websiteUrl: null,
            snapshotSha: null,
            snapshotAt: null,
          },
          results: [],
        },
        after: null,
      }),
      expect.objectContaining({
        adminId,
        action: 'team.member_add',
        targetType: 'team',
        targetId: teamId,
        before: { userId: candidateId, teamId: otherTeamId },
        after: { userId: candidateId, teamId },
      }),
    ]),
  );
});

it('removes a member, records the change, and sends a removal email', async () => {
  const send = vi.spyOn(email, 'sendTeamRemovalEmail').mockResolvedValue();
  await write('delete', memberPath)
    .expect('Cache-Control', 'no-store')
    .expect(204);
  expect(await db.user.findUnique({ where: { id: memberId } })).toMatchObject({
    teamId: null,
  });
  expect(await db.adminLog.findMany(logQuery)).toMatchObject([
    {
      adminId,
      action: 'team.member_remove',
      targetType: 'team',
      targetId: teamId,
      before: { userId: memberId, teamId },
      after: { userId: memberId, teamId: null },
    },
  ]);
  expect(send).toHaveBeenCalledExactlyOnceWith(
    `${memberId}@example.com`,
    teamName,
    'en',
  );
});

it('rejects invalid add requests', async () => {
  for (const [path, body] of [
    [membersPath, {}],
    [membersPath, { userId: 'invalid!' }],
    [membersPath, { userId: candidateId, extra: true }],
    [`${teamsPath}/%ZZ/members`, { userId: candidateId }],
    [`${membersPath}?extra=true`, { userId: candidateId }],
  ] as const) {
    await write('post', path)
      .send(body)
      .expect(400)
      .expect(hasError('validation_failed'));
  }
});

it('rejects invalid remove requests', async () => {
  await write('delete', memberPath)
    .send({})
    .expect(400)
    .expect(hasError('validation_failed'));
  for (const path of [`${membersPath}/invalid!`, `${memberPath}?extra=true`]) {
    await write('delete', path)
      .expect(400)
      .expect(hasError('validation_failed'));
  }
});

it('returns 404 for an unknown team, unknown user or nonmember', async () => {
  await write('post', `${teamsPath}/missing/members`)
    .send({ userId: candidateId })
    .expect(404)
    .expect(hasError('not_found'));
  await write('post', membersPath)
    .send({ userId: 'missing' })
    .expect(404)
    .expect(hasError('not_found'));
  await write('delete', `${teamsPath}/missing/members/${memberId}`)
    .expect(404)
    .expect(hasError('not_found'));
  for (const userId of ['missing', candidateId]) {
    await write('delete', `${membersPath}/${userId}`)
      .expect(404)
      .expect(hasError('not_found'));
  }
});

it('refuses to move a solo leader unless the request confirms the deletion', async () => {
  await createOtherTeam(candidateId);
  const pending = { teamId: otherTeamId, userId: adminId };
  await db.joinRequest.create({ data: pending });
  const response = await write('post', membersPath)
    .send({ userId: candidateId })
    .expect(409)
    .expect(hasError('move_deletes_team'));
  expect(response.body).toMatchObject({
    fields: { teamName: 'Other admin team' },
  });
  expect(
    await db.team.findUnique({ where: { id: otherTeamId } }),
  ).not.toBeNull();
  expect(await db.joinRequest.count({ where: pending })).toBe(1);
  expect(
    await db.user.findUnique({ where: { id: candidateId } }),
  ).toMatchObject({ teamId: otherTeamId });
  expect(await db.adminLog.count(logQuery)).toBe(0);
  await write('post', membersPath)
    .send({ userId: candidateId, deletesTeam: false })
    .expect(400)
    .expect(hasError('validation_failed'));
});

it('answers team_full, not move_deletes_team, when a solo leader moves to a full team', async () => {
  await createOtherTeam(candidateId);
  for (const id of [...extraIds, `${teamId}-extra-3`]) {
    await db.user.create({
      data: { id, name: 'Extra', email: `${id}@example.com`, teamId },
    });
  }
  await write('post', membersPath)
    .send({ userId: candidateId })
    .expect(409)
    .expect(hasError('team_full'));
  expect(
    await db.team.findUnique({ where: { id: otherTeamId } }),
  ).not.toBeNull();
  expect(await db.adminLog.count(logQuery)).toBe(0);
});

it('rejects a same-team add, removal of a leader, and moving a leader whose team has other members', async () => {
  await createOtherTeam(candidateId);
  await write('post', membersPath)
    .send({ userId: memberId })
    .expect(409)
    .expect(hasError('already_in_team'));
  // The flag only confirms a deletion; it can't delete a team that has other members
  await write('post', otherMembersPath)
    .send({ userId: leaderId, deletesTeam: true })
    .expect(409)
    .expect(hasError('leader_must_transfer'));
  expect(await db.team.findUnique({ where: { id: teamId } })).not.toBeNull();
  for (const path of [
    `${membersPath}/${leaderId}`,
    `${otherMembersPath}/${candidateId}`,
  ]) {
    await write('delete', path)
      .expect(409)
      .expect(hasError('leader_must_transfer'));
  }
  expect(await db.adminLog.count(logQuery)).toBe(0);
});

it('allows just one concurrent add to the last spot and keeps the losing solo team', async () => {
  const adminTeamId = `${teamId}-admin-team`;
  await createOtherTeam(adminId, adminTeamId);
  await createOtherTeam(candidateId);
  for (const id of extraIds) {
    await db.user.create({
      data: { id, name: 'Extra', email: `${id}@example.com`, teamId },
    });
  }
  const responses = await Promise.all(
    [adminId, candidateId].map((userId) =>
      write('post', membersPath).send({ userId, deletesTeam: true }),
    ),
  );
  expect(responses.map(({ status }) => status).sort()).toEqual([200, 409]);
  expect(responses.find(({ status }) => status === 409)?.body).toMatchObject({
    error: 'team_full',
  });
  expect(await db.user.count({ where: { teamId } })).toBe(5);
  const winningUserId = responses[0].status === 200 ? adminId : candidateId;
  const winningTeamId = responses[0].status === 200 ? adminTeamId : otherTeamId;
  const logs = await db.adminLog.findMany(logQuery);
  expect(logs).toHaveLength(2);
  expect(logs).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        adminId,
        action: 'team.delete',
        targetType: 'team',
        targetId: winningTeamId,
        after: null,
      }),
      expect.objectContaining({
        adminId,
        action: 'team.member_add',
        targetType: 'team',
        targetId: teamId,
        before: { userId: winningUserId, teamId: winningTeamId },
        after: { userId: winningUserId, teamId },
      }),
    ]),
  );
  const losingTeamId = responses[0].status === 409 ? adminTeamId : otherTeamId;
  expect(
    await db.team.findUnique({ where: { id: losingTeamId } }),
  ).not.toBeNull();
});

async function createOtherTeam(leaderId: string, id = otherTeamId) {
  await db.$transaction(async (tx) => {
    await tx.team.create({
      data: {
        id,
        name: leaderId === adminId ? 'First source team' : 'Other admin team',
        leaderId,
        inviteToken: id,
      },
    });
    await tx.user.update({
      where: { id: leaderId },
      data: { teamId: id },
    });
  });
}
