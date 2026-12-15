import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { expect, it } from 'vitest';
import { app } from '../app.js';
import { db } from '../lib/db.js';
import { hasError } from '../../test/has-error.js';
import {
  decision,
  leaderId,
  login,
  otherLeaderId,
  otherTeamId,
  path,
  post,
  profile,
  requesterId,
  send,
  setupJoinRequestTests,
  teamId,
} from '../../test/join-requests.js';

setupJoinRequestTests();

it('checks sessions, write origins, and permissions for every route', async () => {
  const [leader, requester, otherLeader] = await Promise.all([
    login(leaderId),
    login(requesterId),
    login(otherLeaderId),
  ]);
  const row = await db.joinRequest.create({
    data: { teamId, userId: requesterId },
  });
  await request(app).get(path).expect(401).expect(hasError('not_logged_in'));
  await request(app)
    .get(path)
    .set('Cookie', otherLeader)
    .expect(403)
    .expect(hasError('forbidden'));
  for (const [url, allowed, denied] of [
    [path, requester, null],
    [decision(row.id, 'accept'), leader, otherLeader],
    [decision(row.id, 'decline'), leader, otherLeader],
    [decision(row.id, 'cancel'), requester, leader],
  ] as const) {
    await request(app).post(url).expect(401).expect(hasError('not_logged_in'));
    await post(url, allowed)
      .unset('Origin')
      .expect(403)
      .expect(hasError('forbidden'));
    if (denied)
      await post(url, denied).expect(403).expect(hasError('forbidden'));
    await post(url, allowed)
      .query({ extra: '1' })
      .expect(400)
      .expect(hasError('validation_failed'));
    await post(url, allowed)
      .send({})
      .expect(400)
      .expect(hasError('validation_failed'));
  }
  await post(decision('%ZZ', 'accept'), leader)
    .expect(400)
    .expect(hasError('validation_failed'));
  await post(decision(randomUUID(), 'decline'), leader)
    .expect(404)
    .expect(hasError('not_found'));
  await post(`/api/teams/${randomUUID()}/join-requests`, requester)
    .expect(404)
    .expect(hasError('not_found'));
  expect(send).not.toHaveBeenCalled();
});

it('rejects incomplete or already teamed requesters at creation and again at acceptance', async () => {
  const [leader, requester] = await Promise.all([
    login(leaderId),
    login(requesterId),
  ]);
  const row = await db.joinRequest.create({
    data: { teamId, userId: requesterId },
  });
  for (const [profileChange, error] of [
    [{ school: null }, 'profile_incomplete'],
    [{ school: profile.school, teamId: otherTeamId }, 'already_in_team'],
  ] as const) {
    await db.user.update({ where: { id: requesterId }, data: profileChange });
    await post(path, requester).expect(409).expect(hasError(error));
    await post(decision(row.id, 'accept'), leader)
      .expect(409)
      .expect(hasError(error));
    expect(
      await db.joinRequest.findUnique({ where: { id: row.id } }),
    ).toMatchObject({ status: 'pending' });
  }
  expect(send).not.toHaveBeenCalled();
});

it('keeps the request pending if the team fills before acceptance', async () => {
  const [leader, requester] = await Promise.all([
    login(leaderId),
    login(requesterId),
  ]);
  await post(path, requester).expect(201);
  const { id } = await db.joinRequest.findFirstOrThrow({
    where: { teamId, userId: requesterId, status: 'pending' },
  });
  await db.user.createMany({
    data: Array.from({ length: 4 }, (_, index) => ({
      id: `${teamId}-${index}`,
      email: `${teamId}-${index}@example.com`,
      name: 'New member',
      teamId,
    })),
  });
  await post(decision(id, 'accept'), leader)
    .expect(409)
    .expect(hasError('team_full'));
  expect(await db.joinRequest.findUnique({ where: { id } })).toMatchObject({
    status: 'pending',
  });
  expect(send).toHaveBeenCalledTimes(1);
});

it('rate-limits join request creation per user without affecting another user on the same IP', async () => {
  const firstUserId = `${teamId}-limit-1`;
  const secondUserId = `${teamId}-limit-2`;
  await db.user.createMany({
    data: [firstUserId, secondUserId].map((id) => ({
      ...profile,
      id,
      email: `${id}@example.com`,
      phone: '+359888888888',
      tshirtSize: 'M',
    })),
  });
  const [firstUser, secondUser] = await Promise.all([
    login(firstUserId),
    login(secondUserId),
  ]);

  await post(path, firstUser).expect(201);
  for (let count = 1; count < 20; count++) {
    await post(path, firstUser).expect(409);
  }
  await post(path, firstUser)
    .expect(429)
    .expect('Cache-Control', 'no-store')
    .expect('Retry-After', /^\d+$/)
    .expect(hasError('too_many_requests'));
  await post(path, secondUser).expect(201);
});

it('rate-limits join request writes per IP', async () => {
  const first = await request(app).post(path).expect(401);
  const remaining = Number(
    first.get('RateLimit')?.match(/remaining=(\d+)/)?.[1],
  );
  expect(remaining).toBeGreaterThan(0);
  for (let count = 0; count < remaining; count++) {
    await request(app).post(path).expect(401);
  }
  await request(app)
    .post(path)
    .expect(429)
    .expect('Retry-After', /^\d+$/)
    .expect(hasError('too_many_requests'));
}, 30_000);
