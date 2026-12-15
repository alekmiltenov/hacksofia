import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { loginCookie } from '../../test/login.js';
import { app } from '../app.js';
import { authOrigin } from '../lib/auth.js';
import { db } from '../lib/db.js';

const userId = randomUUID();
const adminId = randomUUID();
const teamId = randomUUID();
// Repeated 0xfb bytes encode to both `-` and `_`.
const bytes = Buffer.alloc(640, 0xfb);
const encoded = bytes.toString('base64url');
const avatar = `v1.${encoded}`;
let cookie: string;
let adminCookie: string;

beforeEach(async () => {
  for (const id of [userId, adminId]) {
    await db.user.create({
      data: {
        id,
        name: 'Doodler',
        email: `${id}@example.com`,
        role: id === adminId ? 'admin' : 'participant',
      },
    });
  }
  cookie = await loginCookie(userId);
  adminCookie = await loginCookie(adminId);
});

afterEach(async () => {
  await db.$transaction([
    db.adminLog.deleteMany({ where: { adminId } }),
    db.team.deleteMany({ where: { id: teamId } }),
    db.user.deleteMany({ where: { id: { in: [userId, adminId] } } }),
  ]);
});

it('saves a drawing, keeps it when omitted and removes it with null', async () => {
  const saved = await patch('/api/me', cookie, { avatar }).expect(200);
  expect(saved.body).toMatchObject({ user: { avatar } });
  const renamed = await patch('/api/me', cookie, { name: 'Artist' });
  expect(renamed.body).toMatchObject({ user: { avatar } });
  const cleared = await patch('/api/me', cookie, { avatar: null }).expect(200);
  expect(cleared.body).toMatchObject({ user: { avatar: null } });
  expect(await storedAvatar()).toBeNull();
});

it.each([
  ['an empty string', ''],
  ['no prefix', encoded],
  ['another version', `v2.${encoded}`],
  ['no bytes', 'v1.'],
  ['639 bytes', `v1.${bytes.subarray(1).toString('base64url')}`],
  ['641 bytes', `v1.${Buffer.alloc(641).toString('base64url')}`],
  ['padding', `${avatar}==`],
  ['the base64 alphabet', `v1.${bytes.toString('base64').replace(/=+$/, '')}`],
  ['a skipped character', `v1. ${encoded}`],
  ['surrounding whitespace', `${avatar}\n`],
  ['nonzero unused bits', `${avatar.slice(0, -1)}x`],
  ['a number', 1],
  ['an array', [avatar]],
  ['an object', { avatar }],
])('rejects a drawing with %s', async (_shape, value) => {
  const response = await patch('/api/me', cookie, { avatar: value });
  expect(response.status).toBe(400);
  expect(response.body).toMatchObject({
    error: 'validation_failed',
    fields: { avatar: 'invalid' },
  });
  expect(await storedAvatar()).toBeNull();
});

it('shows the drawing wherever the public profile appears', async () => {
  await db.$transaction(async (tx) => {
    await tx.team.create({
      data: {
        id: teamId,
        name: `Team ${teamId.slice(0, 8)}`,
        leaderId: userId,
        inviteToken: teamId,
      },
    });
    await tx.user.update({ where: { id: userId }, data: { teamId, avatar } });
  });
  const member = expect.objectContaining({ id: userId, avatar }) as unknown;

  const person = await request(app).get(`/api/people/${userId}`).expect(200);
  expect(person.body).toMatchObject({ person: { avatar } });
  const people = await request(app).get('/api/people').expect(200);
  expect(people.body).toHaveProperty(
    'people',
    expect.arrayContaining([member]),
  );
  const team = await request(app).get(`/api/teams/${teamId}`).expect(200);
  expect(team.body).toMatchObject({ team: { members: [member] } });
  const teams = await request(app).get('/api/teams').expect(200);
  expect(teams.body).toHaveProperty(
    'teams',
    expect.arrayContaining([
      expect.objectContaining({ id: teamId, members: [member] }),
    ]),
  );
  const own = await request(app).get('/api/me').set('Cookie', cookie);
  expect(own.body).toMatchObject({
    user: { avatar },
    team: { members: [member] },
  });
  const users = await request(app)
    .get('/api/admin/users')
    .set('Cookie', adminCookie)
    .expect(200);
  expect(users.body).toHaveProperty('users', expect.arrayContaining([member]));
});

it('lets an admin remove a drawing and logs it', async () => {
  await db.user.update({ where: { id: userId }, data: { avatar } });
  const response = await patch(`/api/admin/users/${userId}`, adminCookie, {
    avatar: null,
  }).expect(200);
  expect(response.body).toMatchObject({ user: { avatar: null } });
  expect(await storedAvatar()).toBeNull();
  const log = await db.adminLog.findFirstOrThrow({ where: { adminId } });
  expect(log).toMatchObject({
    action: 'user.update',
    targetId: userId,
    before: { avatar },
    after: { avatar: null },
  });
});

it('does not let an admin set a drawing', async () => {
  const response = await patch(`/api/admin/users/${userId}`, adminCookie, {
    avatar,
  }).expect(400);
  expect(response.body).toMatchObject({
    error: 'validation_failed',
    fields: { avatar: 'invalid' },
  });
  expect(await storedAvatar()).toBeNull();
  expect(await db.adminLog.count({ where: { adminId } })).toBe(0);
});

function patch(path: string, session: string, body: object) {
  return request(app)
    .patch(path)
    .set('Origin', authOrigin)
    .set('Cookie', session)
    .send(body);
}

async function storedAvatar() {
  const user = await db.user.findUniqueOrThrow({ where: { id: userId } });
  return user.avatar;
}
