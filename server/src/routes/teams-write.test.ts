import { randomUUID } from 'node:crypto';
import { betterAuth } from 'better-auth';
import { testUtils } from 'better-auth/plugins';
import request from 'supertest';
import { afterEach, expect, it } from 'vitest';
import { app } from '../app.js';
import { auth, authOrigin } from '../lib/auth.js';
import { db } from '../lib/db.js';
import { TERMS_VERSION } from '../schemas/profile.js';
import { hasError } from '../../test/has-error.js';

const testAuth = betterAuth({ ...auth.options, plugins: [testUtils()] });
const prefix = randomUUID();
const profile = {
  name: 'Participant',
  school: 'Example School',
  grade: '10',
  skills: ['backend'],
};

afterEach(async () => {
  await db.$transaction([
    db.team.deleteMany({ where: { leaderId: { startsWith: prefix } } }),
    db.user.deleteMany({ where: { id: { startsWith: prefix } } }),
  ]);
});

it.each(['post', 'patch'] as const)(
  'validates %s session, origin, query, and JSON',
  async (method) => {
    const { cookie } = await createUser();
    const call = () => write(method, cookie);
    await call()
      .unset('Cookie')
      .send({ name: 'Valid' })
      .expect(401)
      .expect(hasError('not_logged_in'));
    await call()
      .unset('Origin')
      .send({ name: 'Valid' })
      .expect(403)
      .expect(hasError('forbidden'));
    await call()
      .set('Origin', 'https://other.example')
      .send({ name: 'Valid' })
      .expect(403);
    for (const invalid of [
      call().query({ extra: '1' }).send({ name: 'Valid' }),
      call(),
      call().send({}),
      call().send({ name: 123 }),
      call().send({
        name: 'Valid',
        ...(method === 'post' ? { trackId: 'track' } : { mentorId: 'mentor' }),
      }),
      call().send([{ name: 'Valid' }]),
      call().type('text').send('{"name":"Valid"}'),
      call().type('json').send('{'),
      call().send({ name: 'Ab\0c' }),
      call().send({ name: 'Ab\ud800c' }),
    ]) {
      await invalid.expect(400).expect(hasError('validation_failed'));
    }
    for (const [name, code] of [
      ['  🧩🧩  ', 'too_short'],
      ['🧩'.repeat(41), 'too_long'],
      ['Team\nOne', 'invalid'],
      ['Team\u2029One', 'invalid'],
      ['Team\u202EOne', 'invalid'],
      ['A\u202E', 'invalid'],
      ['\u200B\u200B\u200B', 'too_short'],
    ]) {
      await call()
        .send({ name })
        .expect(400)
        .expect(({ body }) => {
          expect(body).toMatchObject({
            error: 'validation_failed',
            fields: { name: code },
          });
        });
    }
  },
);

it('rejects invalid and unknown rename IDs', async () => {
  const { cookie } = await createUser();
  for (const id of ['%20', '%ZZ', 'a%2Fb']) {
    await write('patch', cookie, id)
      .send({ name: 'Valid' })
      .expect(400)
      .expect(hasError('validation_failed'));
  }
  await write('patch', cookie)
    .send({ name: 'Valid' })
    .expect(404)
    .expect(hasError('not_found'));
});

it('creates and renames a team at the Unicode length limits with a public response', async () => {
  const { id, cookie } = await createUser();
  const name = '🧩🧩🧩';
  const created = await write('post', cookie)
    .send({ name: `\t${name}  ` })
    .expect(201);
  const saved = await db.team.findFirstOrThrow({ where: { leaderId: id } });
  expect(saved.name).toBe(name);
  expect(saved.inviteToken).toMatch(/^[\w-]{43}$/);
  const team = {
    id: saved.id,
    name,
    leaderId: id,
    members: [
      {
        ...profile,
        id,
        github: null,
        bio: null,
        avatar: null,
        lookingForTeam: false,
      },
    ],
    mentor: null,
    track: null,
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
  };
  expect(created.body).toEqual({ team });

  const newName = '🌟'.repeat(40);
  team.name = newName;
  await write('patch', cookie, saved.id)
    .send({ name: ` ${newName} ` })
    .expect(200, { team });
  await request(app).get(`/api/teams/${saved.id}`).expect(200, { team });
});

it('requires a complete profile and no existing membership for creation', async () => {
  const incomplete = await createUser({ phone: null });
  await write('post', incomplete.cookie)
    .send({ name: 'New Team' })
    .expect(409)
    .expect(hasError('profile_incomplete'));
  const leader = await createUser();
  await write('post', leader.cookie).send({ name: 'New Team' }).expect(201);
  await write('post', leader.cookie)
    .send({ name: 'Another Team' })
    .expect(409)
    .expect(hasError('already_in_team'));
});

it('rejects renames by team members and admins outside the team', async () => {
  const [leader, member, admin] = await Promise.all([
    createUser(),
    createUser(),
    createUser({ role: 'admin' }),
  ]);
  await write('post', leader.cookie).send({ name: 'Original' }).expect(201);
  const { id } = await db.team.findFirstOrThrow({
    where: { leaderId: leader.id },
  });
  await db.user.update({ where: { id: member.id }, data: { teamId: id } });
  for (const { cookie } of [member, admin]) {
    await write('patch', cookie, id)
      .send({ name: 'Renamed' })
      .expect(403)
      .expect(hasError('forbidden'));
  }
  expect(await db.team.findUniqueOrThrow({ where: { id } })).toMatchObject({
    name: 'Original',
  });
});

it('handles Bulgarian case collisions on creation and rename', async () => {
  const [first, second] = await Promise.all([createUser(), createUser()]);
  await write('post', first.cookie).send({ name: 'Първи' }).expect(201);
  await write('post', second.cookie)
    .send({ name: ' ПЪРВИ ' })
    .expect(409)
    .expect(hasError('team_name_taken'));
  await write('post', second.cookie).send({ name: 'Втори' }).expect(201);
  const { id } = await db.team.findFirstOrThrow({
    where: { leaderId: second.id },
  });
  await write('patch', second.cookie, id)
    .send({ name: 'първи' })
    .expect(409)
    .expect(hasError('team_name_taken'));
  expect(await db.team.findUniqueOrThrow({ where: { id } })).toMatchObject({
    name: 'Втори',
  });
  await write('patch', second.cookie, id).send({ name: 'ВТОРИ' }).expect(200);
});

it('creates only one team for concurrent requests from the same participant', async () => {
  const { id, cookie } = await createUser();
  const responses = await Promise.all(
    ['One Team', 'Two Teams'].map((name) =>
      write('post', cookie).send({ name }),
    ),
  );
  expect(responses.map(({ status }) => status).sort()).toEqual([201, 409]);
  expect(responses.find(({ status }) => status === 409)?.body).toMatchObject({
    error: 'already_in_team',
  });
  const user = await db.user.findUniqueOrThrow({
    where: { id },
    include: { ledTeams: true },
  });
  expect(user.teamId).not.toBeNull();
  expect(user.ledTeams).toMatchObject([{ id: user.teamId, leaderId: id }]);
});

it('rolls back team creation if writing its first membership fails', async () => {
  const { id, cookie } = await createUser({ name: 'Rollback Participant' });
  await db.$executeRaw`
    ALTER TABLE "user" ADD CONSTRAINT "test_team_write_rollback"
    CHECK ("teamId" IS NULL OR "name" <> 'Rollback Participant') NOT VALID`;
  try {
    await write('post', cookie).send({ name: 'Rollback Team' }).expect(500, {
      error: 'internal_error',
      message: 'An unexpected error occurred.',
    });
    expect(await db.team.count({ where: { leaderId: id } })).toBe(0);
    expect(await db.user.findUniqueOrThrow({ where: { id } })).toMatchObject({
      teamId: null,
    });
  } finally {
    await db.$executeRaw`ALTER TABLE "user" DROP CONSTRAINT "test_team_write_rollback"`;
  }
});

async function createUser(
  overrides: { name?: string; phone?: null; role?: 'admin' } = {},
) {
  const id = `${prefix}-${randomUUID()}`;
  await db.user.create({
    data: {
      ...profile,
      id,
      email: `${id}@example.com`,
      tshirtSize: 'M',
      termsVersion: TERMS_VERSION,
      phone: '+359888000111',
      allergies: 'Nuts',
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

function write(
  method: 'post' | 'patch',
  cookie: string,
  id: string = randomUUID(),
) {
  const path = method === 'post' ? '/api/teams' : `/api/teams/${id}`;
  return request(app)
    [method](path)
    .set('Cookie', cookie)
    .set('Origin', authOrigin);
}
