import { randomUUID } from 'node:crypto';
import { betterAuth } from 'better-auth';
import { testUtils } from 'better-auth/plugins';
import request from 'supertest';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { app } from '../app.js';
import { auth, authOrigin } from '../lib/auth.js';
import { db } from '../lib/db.js';
import { TERMS_VERSION } from '../schemas/profile.js';
import { hasError } from '../../test/has-error.js';

const testAuth = betterAuth({ ...auth.options, plugins: [testUtils()] });
const prefix = randomUUID();
const unchanged = { stack: [], openRoles: [], targetSize: null };
let teamId: string;
let leader: Awaited<ReturnType<typeof createUser>>;
let member: typeof leader;

beforeEach(async () => {
  leader = await createUser();
  member = await createUser();
  teamId = `${prefix}-${randomUUID()}`;
  await db.$transaction(async (tx) => {
    await tx.team.create({
      data: {
        id: teamId,
        name: `Team ${randomUUID().slice(0, 8)}`,
        leaderId: leader.id,
        inviteToken: teamId,
      },
    });
    await tx.user.updateMany({
      where: { id: { in: [leader.id, member.id] } },
      data: { teamId },
    });
  });
});

afterEach(async () => {
  await db.$transaction([
    db.team.deleteMany({ where: { id: { startsWith: prefix } } }),
    db.user.deleteMany({ where: { id: { startsWith: prefix } } }),
  ]);
});

it('lets any member set the stack and open roles and shows them publicly', async () => {
  const fields = {
    stack: ['  React ', 'Go', '🧩'.repeat(30)],
    openRoles: ['Designer', 'a'.repeat(40)],
  };
  const saved = {
    stack: ['React', 'Go', '🧩'.repeat(30)],
    openRoles: fields.openRoles,
    targetSize: null,
  };
  await patch(member.cookie, fields)
    .expect(200)
    .expect(({ body }) => expect(body).toMatchObject({ team: saved }));
  await request(app)
    .get(`/api/teams/${teamId}`)
    .expect(200)
    .expect(({ body }) => expect(body).toMatchObject({ team: saved }));
  const list = await request(app).get('/api/teams').expect(200);
  const { teams } = list.body as { teams: { id: string }[] };
  expect(teams.find(({ id }) => id === teamId)).toMatchObject(saved);
  await patch(leader.cookie, { stack: [], openRoles: [] })
    .expect(200)
    .expect(({ body }) => expect(body).toMatchObject({ team: unchanged }));
});

it('lets only the leader set the target size', async () => {
  await patch(member.cookie, { targetSize: 4, stack: ['React'] })
    .expect(403)
    .expect(hasError('forbidden'));
  expect(await getTeam()).toMatchObject(unchanged);
  await patch(leader.cookie, { targetSize: 4 })
    .expect(200)
    .expect(({ body }) =>
      expect(body).toMatchObject({ team: { targetSize: 4 } }),
    );
  await patch(leader.cookie, { targetSize: null })
    .expect(200)
    .expect(({ body }) =>
      expect(body).toMatchObject({ team: { targetSize: null } }),
    );
});

it('rejects non-members, including admins', async () => {
  const [outsider, admin] = await Promise.all([
    createUser(),
    createUser({ role: 'admin' }),
  ]);
  for (const { cookie } of [outsider, admin]) {
    await patch(cookie, { stack: ['React'] })
      .expect(403)
      .expect(hasError('forbidden'));
  }
  expect(await getTeam()).toMatchObject(unchanged);
});

it('accepts different words', async () => {
  const stack = ['Σοφία', 'Σοφίας', 'kır', 'kir'];
  await patch(leader.cookie, { stack, openRoles: ['kır', 'kir'] }).expect(200);
});

it('accepts the item limits', async () => {
  const stack = Array.from({ length: 10 }, (_, index) => `Tech ${index}`);
  const openRoles = Array.from({ length: 5 }, (_, index) => `Role ${index}`);
  await patch(leader.cookie, { stack, openRoles, targetSize: 5 })
    .expect(200)
    .expect(({ body }) =>
      expect(body).toMatchObject({ team: { stack, openRoles, targetSize: 5 } }),
    );
  await patch(leader.cookie, { targetSize: 2 }).expect(200);
});

it.each([
  ['stack not an array', { stack: 'React' }, { stack: 'invalid' }],
  ['stack null', { stack: null }, { stack: 'invalid' }],
  [
    'stack over 10 items',
    { stack: Array.from({ length: 11 }, (_, index) => `T${index}`) },
    { stack: 'too_long' },
  ],
  ['empty stack item', { stack: ['React', '  '] }, { 'stack.1': 'too_short' }],
  [
    'stack item over 30',
    { stack: ['a'.repeat(31)] },
    { 'stack.0': 'too_long' },
  ],
  ['stack item with NUL', { stack: ['a\u0000b'] }, { 'stack.0': 'invalid' }],
  ['stack item not text', { stack: [5] }, { 'stack.0': 'invalid' }],
  [
    'duplicate stack items',
    { stack: ['React', ' react'] },
    { stack: 'invalid' },
  ],
  [
    'Greek sigma variants in stack',
    { stack: ['Σ', 'ς'] },
    { stack: 'invalid' },
  ],
  ['ß and SS in stack', { stack: ['Straße', 'STRASSE'] }, { stack: 'invalid' }],
  ['ẞ and ss in stack', { stack: ['STRAẞE', 'strasse'] }, { stack: 'invalid' }],
  [
    'open roles over 5 items',
    { openRoles: Array.from({ length: 6 }, (_, index) => `R${index}`) },
    { openRoles: 'too_long' },
  ],
  [
    'open role over 40',
    { openRoles: ['a'.repeat(41)] },
    { 'openRoles.0': 'too_long' },
  ],
  ['empty open role', { openRoles: [''] }, { 'openRoles.0': 'too_short' }],
  [
    'duplicate open roles',
    { openRoles: ['Designer', 'DESIGNER'] },
    { openRoles: 'invalid' },
  ],
  [
    'Greek sigma variants in open roles',
    { openRoles: ['σ', 'ς'] },
    { openRoles: 'invalid' },
  ],
  ['target size 1', { targetSize: 1 }, { targetSize: 'too_low' }],
  ['target size 6', { targetSize: 6 }, { targetSize: 'too_high' }],
  ['fractional target size', { targetSize: 2.5 }, { targetSize: 'invalid' }],
  ['text target size', { targetSize: '3' }, { targetSize: 'invalid' }],
  [
    'unknown field',
    { stack: ['React'], pitch: 'x' },
    { pitch: 'unknown_field' },
  ],
])('rejects %s', async (_, body, fields) => {
  const response = await patch(leader.cookie, body).expect(400);
  expect(response.body).toMatchObject({ error: 'validation_failed', fields });
  expect(await getTeam()).toMatchObject(unchanged);
});

function getTeam() {
  return db.team.findUniqueOrThrow({ where: { id: teamId } });
}

async function createUser(overrides: { role?: 'admin' } = {}) {
  const id = `${prefix}-${randomUUID()}`;
  await db.user.create({
    data: {
      id,
      email: `${id}@example.com`,
      name: 'Participant',
      school: 'Example School',
      grade: '10',
      skills: ['backend'],
      tshirtSize: 'M',
      termsVersion: TERMS_VERSION,
      phone: '+359888000111',
      locale: 'en',
      ...overrides,
    },
  });
  const { test } = await testAuth.$context;
  const {
    cookies: [session],
  } = await test.login({ userId: id });
  return { id, cookie: `${session.name}=${session.value}` };
}

function patch(cookie: string, body: object) {
  return request(app)
    .patch(`/api/teams/${teamId}`)
    .set('Cookie', cookie)
    .set('Origin', authOrigin)
    .send(body);
}
