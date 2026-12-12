import { randomUUID } from 'node:crypto';
import { betterAuth } from 'better-auth';
import { testUtils } from 'better-auth/plugins';
import request from 'supertest';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { app } from '../app.js';
import { auth, authOrigin } from '../lib/auth.js';
import { db } from '../lib/db.js';

const testAuth = betterAuth({ ...auth.options, plugins: [testUtils()] });
const teamId = randomUUID();
const teamName = `Team ${teamId.slice(0, 8)}`;
const leaderId = `${teamId}-leader`;
const memberId = `${teamId}-member`;
const trackId = `${teamId}-track`;
let leaderCookie: string;
let memberCookie: string;

beforeEach(async () => {
  await db.$transaction(async (tx) => {
    await tx.user.createMany({
      data: [leaderId, memberId].map((id) => ({
        id,
        name: 'Participant',
        email: `${id}@example.com`,
      })),
    });
    await tx.team.create({
      data: { id: teamId, name: teamName, inviteToken: teamId, leaderId },
    });
    await tx.user.updateMany({
      where: { id: { in: [leaderId, memberId] } },
      data: { teamId },
    });
  });
  const { test } = await testAuth.$context;
  const leader = await test.login({ userId: leaderId });
  const member = await test.login({ userId: memberId });
  leaderCookie = `${leader.cookies[0].name}=${leader.cookies[0].value}`;
  memberCookie = `${member.cookies[0].name}=${member.cookies[0].value}`;
});

afterEach(async () => {
  await db.$transaction([
    db.team.deleteMany({ where: { id: teamId } }),
    db.user.deleteMany({ where: { id: { in: [leaderId, memberId] } } }),
    db.track.deleteMany({ where: { id: trackId } }),
  ]);
});

it('lets the leader set and clear the track and exposes it in public reads', async () => {
  const track = await db.track.create({
    data: { id: trackId, nameBg: 'Софтуер', nameEn: 'Software' },
  });
  const result = await patch(leaderCookie, {
    name: 'Renamed Team',
    trackId,
    projectTitle: 'Project',
  }).expect(200);
  const body = result.body as { team: { id: string } };
  expect(body).toMatchObject({
    team: {
      id: teamId,
      name: 'Renamed Team',
      track,
      project: { title: 'Project' },
    },
  });
  expect(body.team).not.toHaveProperty('trackId');
  await request(app).get(`/api/teams/${teamId}`).expect(200, body);
  const list = await request(app).get('/api/teams').expect(200);
  const { teams } = list.body as { teams: { id: string }[] };
  expect(teams.find(({ id }) => id === teamId)).toEqual(body.team);

  const updated = await patch(memberCookie, { projectTitle: 'Updated' }).expect(
    200,
  );
  expect(updated.body).toMatchObject({
    team: { track, project: { title: 'Updated' } },
  });
  const cleared = await patch(leaderCookie, { trackId: null }).expect(200);
  expect(cleared.body).toMatchObject({
    team: { track: null, project: { title: 'Updated' } },
  });
});

it('rejects both setting and clearing the track by a member without saving the project edit', async () => {
  await db.track.create({ data: { id: trackId, nameBg: 'Софтуер' } });
  await patch(leaderCookie, { trackId }).expect(200);
  for (const value of [trackId, null]) {
    const response = await patch(memberCookie, {
      trackId: value,
      projectTitle: 'Rejected',
    }).expect(403);
    expect(response.body).toMatchObject({ error: 'forbidden' });
  }
  const team = await db.team.findUniqueOrThrow({ where: { id: teamId } });
  expect(team).toMatchObject({ trackId, projectTitle: null });
});

it.each([trackId, 'invalid/id'])(
  'returns the track field error for %s and saves no other fields',
  async (value) => {
    const response = await patch(leaderCookie, {
      trackId: value,
      name: 'Rejected Team',
      projectTitle: 'Rejected',
    }).expect(400);
    expect(response.body).toMatchObject({
      error: 'validation_failed',
      fields: { trackId: 'invalid' },
    });
    const team = await db.team.findUniqueOrThrow({ where: { id: teamId } });
    expect(team).toMatchObject({
      name: teamName,
      trackId: null,
      projectTitle: null,
    });
  },
);

it('clears the selection when the selected track is deleted', async () => {
  const track = await db.track.create({
    data: { id: trackId, nameBg: 'Софтуер' },
  });
  const selected = await patch(leaderCookie, { trackId }).expect(200);
  expect(selected.body).toMatchObject({ team: { track } });
  await db.track.delete({ where: { id: trackId } });
  const team = await db.team.findUniqueOrThrow({ where: { id: teamId } });
  expect(team.trackId).toBeNull();
  const response = await request(app).get(`/api/teams/${teamId}`).expect(200);
  expect(response.body).toMatchObject({ team: { track: null } });
});

function patch(cookie: string, body: object) {
  return request(app)
    .patch(`/api/teams/${teamId}`)
    .set('Cookie', cookie)
    .set('Origin', authOrigin)
    .send(body);
}
