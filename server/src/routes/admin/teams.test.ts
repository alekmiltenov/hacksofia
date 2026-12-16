import request from 'supertest';
import { expect, it } from 'vitest';
import { app } from '../../app.js';
import { db } from '../../lib/db.js';
import {
  adminCookie,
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

setupAdminTeams();

it('creates a team with its leader, cancels pending items, and logs the creation', async () => {
  const pending = { teamId, userId: candidateId };
  await db.joinRequest.create({ data: pending });
  await db.invitation.create({ data: pending });
  const response = await write('post', teamsPath)
    .send({ name: '  Organizer team  ', leaderId: candidateId })
    .expect('Cache-Control', 'no-store')
    .expect(201);
  const { team } = response.body as {
    team: { id: string; inviteToken?: string };
  };
  expect(team).toMatchObject({
    name: 'Organizer team',
    leaderId: candidateId,
    members: [{ id: candidateId }],
  });
  expect(team.inviteToken).toBeUndefined();
  expect(
    await db.user.findUnique({ where: { id: candidateId } }),
  ).toMatchObject({ placedInTeamId: team.id });
  expect(await db.joinRequest.findFirst({ where: pending })).toMatchObject({
    status: 'cancelled',
  });
  expect(await db.invitation.findFirst({ where: pending })).toMatchObject({
    status: 'cancelled',
  });
  expect(await db.adminLog.findMany({ where: { adminId } })).toMatchObject([
    {
      adminId,
      action: 'team.create',
      targetType: 'team',
      targetId: team.id,
      before: null,
      after: {
        id: team.id,
        name: 'Organizer team',
        leaderId: candidateId,
        memberIds: [candidateId],
      },
    },
  ]);
  const incomplete = await request(app)
    .get(`${teamsPath}/incomplete`)
    .set('Cookie', adminCookie)
    .expect(200);
  const { teams } = incomplete.body as { teams: { id: string }[] };
  expect(teams.some(({ id }) => id === team.id)).toBe(true);
});

it('updates team information and leadership, replaces a mentor while selection is closed, and clears optional fields', async () => {
  const track = await db.track.create({
    data: { id: teamId, nameBg: 'Track' },
  });
  const oldMentor = await db.mentor.create({
    data: { id: `${teamId}-old`, name: 'Old', expertiseBg: 'Tech' },
  });
  const mentor = await db.mentor.create({
    data: { id: teamId, name: 'Hidden', expertiseBg: 'Tech', isVisible: false },
  });
  await db.team.update({
    where: { id: teamId },
    data: { mentorId: oldMentor.id },
  });
  const patch = {
    name: 'Renamed team',
    trackId: track.id,
    leaderId: memberId,
    mentorId: mentor.id,
    projectTitle: 'New project',
    projectDescription: 'Description',
    repoUrl: 'https://github.com/hacksofia/example',
    websiteUrl: 'https://example.com',
  };
  const response = await write('patch', teamPath)
    .send(patch)
    .expect('Cache-Control', 'no-store')
    .expect(200);
  const project = {
    title: patch.projectTitle,
    description: patch.projectDescription,
    repoUrl: patch.repoUrl,
    websiteUrl: patch.websiteUrl,
  };
  expect(response.body).toMatchObject({
    team: {
      name: patch.name,
      leaderId: memberId,
      track,
      mentor: { id: mentor.id },
      project,
    },
  });
  expect(await db.adminLog.findMany({ where: { adminId } })).toMatchObject([
    {
      adminId,
      action: 'team.update',
      targetType: 'team',
      targetId: teamId,
      before: {
        name: teamName,
        leaderId,
        mentorId: oldMentor.id,
        trackId: null,
        project: { title: 'Original project' },
      },
      after: {
        name: patch.name,
        leaderId: memberId,
        trackId: track.id,
        mentorId: mentor.id,
        project,
      },
    },
  ]);
  await write('patch', teamPath).send({ mentorId: mentor.id }).expect(200);
  await write('patch', teamPath)
    .send({ trackId: null, mentorId: null, projectTitle: null })
    .expect(200)
    .expect(({ body }) =>
      expect(body).toMatchObject({
        team: {
          track: null,
          mentor: null,
          project: { ...project, title: null },
        },
      }),
    );
});

it('sets the stack, open roles and target size and logs them', async () => {
  const patch = {
    stack: ['React', 'Go'],
    openRoles: ['Designer'],
    targetSize: 4,
  };
  await write('patch', teamPath)
    .send(patch)
    .expect(200)
    .expect(({ body }) => expect(body).toMatchObject({ team: patch }));
  expect(await db.adminLog.findMany({ where: { adminId } })).toMatchObject([
    {
      action: 'team.update',
      targetId: teamId,
      before: { stack: [], openRoles: [], targetSize: null },
      after: patch,
    },
  ]);
  await write('patch', teamPath)
    .send({ stack: ['react', 'React'] })
    .expect(400)
    .expect(({ body }) =>
      expect(body).toMatchObject({
        error: 'validation_failed',
        fields: { stack: 'invalid' },
      }),
    );
});

it('rejects a team name with a line break or a direction mark', async () => {
  for (const name of ['Team\nOne', 'Team\u202Eone']) {
    for (const [method, path, body] of [
      ['post', teamsPath, { name, leaderId: candidateId }],
      ['patch', teamPath, { name }],
    ] as const) {
      await write(method, path)
        .send(body)
        .expect(400)
        .expect(({ body: error }) =>
          expect(error).toMatchObject({ fields: { name: 'invalid' } }),
        );
    }
  }
});

it('deletes the team, frees its members, and logs its pre-delete state', async () => {
  await db.joinRequest.create({ data: { teamId, userId: candidateId } });
  await db.invitation.create({ data: { teamId, userId: candidateId } });
  const result = await db.result.create({
    data: { teamId, place: 1, awardBg: 'Първо място', note: 'Great', order: 1 },
  });
  await write('delete', teamPath)
    .expect('Cache-Control', 'no-store')
    .expect(204);
  expect(await db.team.findUnique({ where: { id: teamId } })).toBeNull();
  expect(
    await db.user.count({
      where: { id: { in: [leaderId, memberId] }, teamId: null },
    }),
  ).toBe(2);
  expect(await db.joinRequest.count({ where: { teamId } })).toBe(0);
  expect(await db.invitation.count({ where: { teamId } })).toBe(0);
  expect(await db.adminLog.findMany({ where: { adminId } })).toMatchObject([
    {
      adminId,
      action: 'team.delete',
      targetType: 'team',
      targetId: teamId,
      before: {
        id: teamId,
        name: teamName,
        leaderId,
        memberIds: [leaderId, memberId],
        project: { title: 'Original project' },
        results: [
          {
            id: result.id,
            place: 1,
            awardBg: 'Първо място',
            awardEn: null,
            order: 1,
          },
        ],
      },
      after: null,
    },
  ]);
});
