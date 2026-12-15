import request from 'supertest';
import { expect, it, vi } from 'vitest';
import { app } from '../../app.js';
import { db } from '../../lib/db.js';
import { authOrigin } from '../../lib/auth.js';
import { hasError } from '../../../test/has-error.js';
import { loginCookie } from '../../../test/login.js';
import {
  adminCookie,
  adminId,
  candidateId,
  leaderId,
  setupAdminTeams,
  teamId,
  teamName,
  teamPath,
  teamsPath,
  write,
} from '../../../test/admin-teams.js';

setupAdminTeams();

it('requires a session, admin role, and site origin', async () => {
  const participant = await loginCookie(candidateId);
  for (const [method, path] of [
    ['post', teamsPath],
    ['patch', teamPath],
    ['delete', teamPath],
    ['post', `${teamPath}/members`],
    ['delete', `${teamPath}/members/${leaderId}`],
  ] as const) {
    await request(app)
      [method](path)
      .set('Origin', authOrigin)
      .expect(401)
      .expect(hasError('not_logged_in'));
    await write(method, path, participant)
      .expect(403)
      .expect(hasError('forbidden'));
    await request(app)
      [method](path)
      .set('Cookie', adminCookie)
      .expect(403)
      .expect(hasError('forbidden'));
  }
});

it('serializes competing writes for the last mentor spot', async () => {
  const response = await write('post', teamsPath)
    .send({ name: 'Competing team', leaderId: candidateId })
    .expect(201);
  const { team } = response.body as { team: { id: string } };
  const { id: mentorId } = await db.mentor.create({
    data: { id: teamId, name: 'Mentor', expertiseBg: 'Tech', maxTeams: 1 },
  });
  let pending: Promise<request.Response[]> | undefined;
  try {
    await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "Mentor" WHERE id = ${mentorId} FOR UPDATE`;
      pending = Promise.all([
        write('patch', teamPath).send({ mentorId }),
        write('patch', `${teamsPath}/${team.id}`).send({ mentorId }),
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
    await pending;
  }
  const responses = await pending;
  expect(responses?.map(({ status }) => status).sort()).toEqual([200, 409]);
  expect(responses?.find(({ status }) => status === 409)?.body).toMatchObject({
    error: 'mentor_full',
  });
  expect(await db.team.count({ where: { mentorId } })).toBe(1);
  expect(
    await db.adminLog.count({ where: { adminId, action: 'team.update' } }),
  ).toBe(1);
});

it('rejects invalid input and missing IDs', async () => {
  for (const body of [
    {},
    { members: [] },
    { repoUrl: 'https://example.com' },
    { leaderId: candidateId },
  ]) {
    await write('patch', teamPath)
      .send(body)
      .expect(400)
      .expect(hasError('validation_failed'));
  }
  await write('post', teamsPath)
    .send({ name: 'ab', leaderId: candidateId })
    .expect(400)
    .expect(hasError('validation_failed'));
  await write('delete', teamPath)
    .send({})
    .expect(400)
    .expect(hasError('validation_failed'));
  await write('delete', `${teamPath}?x=true`)
    .expect(400)
    .expect(hasError('validation_failed'));
  await write('delete', `${teamsPath}/%ZZ`)
    .expect(400)
    .expect(hasError('validation_failed'));
  await write('delete', `${teamsPath}/missing`)
    .expect(404)
    .expect(hasError('not_found'));
  await write('patch', `${teamsPath}/missing`)
    .send({ name: teamName })
    .expect(404)
    .expect(hasError('not_found'));
  await write('post', teamsPath)
    .send({ name: 'Missing leader', leaderId: 'missing' })
    .expect(404)
    .expect(hasError('not_found'));
  for (const field of ['trackId', 'leaderId', 'mentorId']) {
    await write('patch', teamPath)
      .send({ [field]: 'missing' })
      .expect(404)
      .expect(hasError('not_found'));
  }
  expect(await db.adminLog.count({ where: { adminId } })).toBe(0);
});

it('rejects team creation conflicts and case-insensitive renames', async () => {
  await write('post', teamsPath)
    .send({ name: 'Another team', leaderId })
    .expect(409)
    .expect(hasError('already_in_team'));
  await write('post', teamsPath)
    .send({ name: teamName.toUpperCase(), leaderId: candidateId })
    .expect(409)
    .expect(hasError('team_name_taken'));
  const response = await write('post', teamsPath)
    .send({ name: 'Second team', leaderId: candidateId })
    .expect(201);
  const { team } = response.body as { team: { id: string } };
  await write('patch', `${teamsPath}/${team.id}`)
    .send({ name: teamName.toLowerCase() })
    .expect(409)
    .expect(hasError('team_name_taken'));
  expect(await db.adminLog.count({ where: { adminId } })).toBe(1);
});
