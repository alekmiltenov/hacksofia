import { randomUUID } from 'node:crypto';
import { betterAuth } from 'better-auth';
import { testUtils } from 'better-auth/plugins';
import request from 'supertest';
import { afterEach, expect, it } from 'vitest';
import { app } from '../../app.js';
import type { Prisma, Team } from '../../generated/prisma/client.js';
import { auth } from '../../lib/auth.js';
import { db } from '../../lib/db.js';

const testAuth = betterAuth({ ...auth.options, plugins: [testUtils()] });
const prefix = randomUUID();
const path = '/api/admin/teams/incomplete';
const project = {
  projectTitle: 'Demo',
  projectDescription: 'A project description.',
  repoUrl: 'https://github.com/example/demo',
};

afterEach(async () => {
  await db.$transaction([
    db.team.deleteMany({ where: { id: { startsWith: prefix } } }),
    db.user.deleteMany({ where: { id: { startsWith: prefix } } }),
  ]);
});

it('rejects visitors', async () => {
  await request(app)
    .get(path)
    .expect('Cache-Control', 'no-store')
    .expect(401)
    .expect(({ body }) =>
      expect(body).toMatchObject({ error: 'not_logged_in' }),
    );
});

it('rejects participants', async () => {
  const cookie = await signIn('participant');
  await request(app)
    .get(path)
    .set('Cookie', cookie)
    .expect(403)
    .expect(({ body }) => expect(body).toMatchObject({ error: 'forbidden' }));
});

it('rejects query parameters and request bodies', async () => {
  const cookie = await signIn('admin');
  await request(app)
    .get(`${path}?extra=true`)
    .set('Cookie', cookie)
    .expect(400)
    .expect(({ body }) =>
      expect(body).toMatchObject({
        error: 'validation_failed',
        fields: { extra: 'unknown_field' },
      }),
    );
  await request(app)
    .get(path)
    .set('Cookie', cookie)
    .send({})
    .expect(400)
    .expect(({ body }) =>
      expect(body).toMatchObject({ error: 'validation_failed' }),
    );
});

it.each([
  ['solo', 1, {}, ['one_member']],
  ['title', 2, { projectTitle: null }, ['missing_project_title']],
  [
    'description',
    2,
    { projectDescription: '' },
    ['missing_project_description'],
  ],
  ['repo', 2, { repoUrl: null }, ['missing_repo_url']],
  [
    'multiple',
    1,
    { projectTitle: '', projectDescription: null, repoUrl: '' },
    [
      'one_member',
      'missing_project_title',
      'missing_project_description',
      'missing_repo_url',
    ],
  ],
] as const)(
  'reports reasons for the %s team',
  async (name, count, fields, reasons) => {
    const cookie = await signIn('admin');
    const incomplete = await createTeam(name, count, fields);
    await createTeam('complete', 2);

    await request(app)
      .get(path)
      .set('Cookie', cookie)
      .expect('Cache-Control', 'no-store')
      .expect(200, {
        teams: [{ ...incomplete, reasons }],
        teamlessParticipants: [],
      });
  },
);

it('only lists teamless participants and includes unfinished profiles', async () => {
  const cookie = await signIn('admin');
  const newcomer = await createUser('newcomer', { name: '' });
  const teamless = await createUser('teamless', {
    grade: '10',
    school: 'Example School',
    skills: ['backend'],
  });
  await createUser('master', {
    email: 'master@example.com',
    emailVerified: true,
  });
  await createTeam('complete', 2);

  await request(app)
    .get(path)
    .set('Cookie', cookie)
    .expect(200, { teams: [], teamlessParticipants: [newcomer, teamless] });
});

async function createUser(
  name: string,
  fields: Partial<Prisma.UserCreateInput> = {},
) {
  const id = `${prefix}-${name}`;
  return db.user.create({
    data: { id, name, email: `${id}@example.com`, ...fields },
    select: {
      id: true,
      name: true,
      email: true,
      school: true,
      grade: true,
      skills: true,
    },
  });
}

async function signIn(role: 'participant' | 'admin') {
  const user = await createUser(role, { role });
  const { test } = await testAuth.$context;
  const {
    cookies: [cookie],
  } = await test.login({ userId: user.id });
  return `${cookie.name}=${cookie.value}`;
}

async function createTeam(
  name: string,
  memberCount: 1 | 2,
  fields: Partial<Pick<Team, keyof typeof project>> = {},
) {
  const leader = await createUser(`${name}-leader`);
  const id = `${prefix}-${name}`;
  await db.$transaction(async (tx) => {
    await tx.team.create({
      data: {
        id,
        name,
        leaderId: leader.id,
        inviteToken: id,
        ...project,
        ...fields,
      },
    });
    await tx.user.update({ where: { id: leader.id }, data: { teamId: id } });
  });
  const members = [{ id: leader.id, name: leader.name, email: leader.email }];
  if (memberCount === 2) {
    const member = await createUser(`${name}-member`, {
      team: { connect: { id } },
    });
    members.push({ id: member.id, name: member.name, email: member.email });
  }
  return { id, name, members };
}
