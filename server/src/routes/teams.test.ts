import { randomUUID } from 'node:crypto';
import { betterAuth } from 'better-auth';
import { testUtils } from 'better-auth/plugins';
import request from 'supertest';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { app } from '../app.js';
import { auth, authOrigin } from '../lib/auth.js';
import { db } from '../lib/db.js';
import { TERMS_VERSION } from '../schemas/profile.js';

const testAuth = betterAuth({ ...auth.options, plugins: [testUtils()] });
const prefix = randomUUID();
const profile = {
  school: 'Example School',
  grade: '10',
  skills: ['backend'],
  github: 'example-handle',
  bio: 'Building a project.',
  avatar: null,
};
const leader = { ...profile, id: `${prefix}-1`, name: 'Team Leader' };
const member = { ...profile, id: `${prefix}-2`, name: 'Team Member' };
const soloLeader = { ...profile, id: `${prefix}-3`, name: 'Solo Leader' };
const privateFields = {
  tshirtSize: 'M',
  termsVersion: TERMS_VERSION,
  termsAcceptedAt: '2026-12-15T10:00:00.000Z',
  allergiesConsentAt: '2026-12-15T10:00:00.000Z',
  allergies: 'Nuts',
  phone: '+359888000111',
  locale: 'en',
} as const;
const teams = [
  {
    id: `${prefix}-1`,
    name: `Team ${prefix.slice(0, 8)}`,
    leaderId: leader.id,
    members: [leader, member].map((user) => ({
      ...user,
      lookingForTeam: false,
    })),
    mentor: null,
    track: null,
    stack: [],
    openRoles: [],
    targetSize: null,
    project: {
      title: 'Project title',
      description: 'Project description',
      repoUrl: 'https://github.com/owner/repo',
      websiteUrl: 'https://example.com',
      snapshotSha: null,
      snapshotAt: null,
    },
  },
  {
    id: `${prefix}-2`,
    name: `Solo ${prefix.slice(0, 8)}`,
    leaderId: soloLeader.id,
    members: [{ ...soloLeader, lookingForTeam: false }],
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
  },
];
const [team] = teams;
const inviteToken = randomUUID();

beforeAll(async () => {
  await db.$transaction(async (tx) => {
    await tx.user.createMany({
      data: [leader, member, soloLeader].map((user) => ({
        ...user,
        ...privateFields,
        email: `${user.id}@example.com`,
        emailVerified: true,
        image: 'https://example.com/avatar.png',
      })),
    });
    for (const { id, name, leaderId, members } of teams) {
      await tx.team.create({
        data: {
          id,
          name,
          leaderId,
          inviteToken: id === team.id ? inviteToken : randomUUID(),
          ...(id === team.id && {
            projectTitle: team.project.title,
            projectDescription: team.project.description,
            repoUrl: team.project.repoUrl,
            websiteUrl: team.project.websiteUrl,
          }),
        },
      });
      await tx.user.updateMany({
        where: { id: { in: members.map((member) => member.id) } },
        data: { teamId: id },
      });
    }
  });
});

afterAll(async () => {
  await db.$transaction([
    db.team.deleteMany({ where: { id: { startsWith: prefix } } }),
    db.user.deleteMany({ where: { id: { startsWith: prefix } } }),
  ]);
});

it('lists all teams and reads a team anonymously using only public fields', async () => {
  await request(app).get('/api/teams').expect(200, { teams });
  await request(app).get(`/api/teams/${team.id}`).expect(200, { team });
});

it.each([
  ['/api/teams?extra=true', 'extra', 'unknown_field'],
  [`/api/teams/${team.id}?extra=true`, 'extra', 'unknown_field'],
  ['/api/teams/%20', 'id', 'invalid'],
  ['/api/teams/%ZZ', 'id', 'invalid'],
])('rejects invalid input in %s', async (path, field, code) => {
  const response = await request(app).get(path).expect(400);
  expect(response.body).toMatchObject({
    error: 'validation_failed',
    fields: { [field]: code },
  });
});

it.each(['/api/teams', `/api/teams/${team.id}`])(
  'rejects a request body at %s',
  async (path) => {
    const response = await request(app).get(path).send({}).expect(400);
    expect(response.body).toMatchObject({ error: 'validation_failed' });
  },
);

it('returns 404 for an unknown team ID', async () => {
  const response = await request(app)
    .get(`/api/teams/${randomUUID()}`)
    .expect(404);
  expect(response.body).toMatchObject({ error: 'not_found' });
});

it('returns the saved membership on GET and PATCH /api/me', async () => {
  const { test } = await testAuth.$context;
  const {
    cookies: [session],
  } = await test.login({ userId: member.id });
  const cookie = `${session.name}=${session.value}`;
  const expected = {
    user: {
      ...member,
      ...privateFields,
      email: `${member.id}@example.com`,
      role: 'participant',
      isProfileComplete: true,
    },
    team: { ...team, inviteToken },
    joinRequests: [],
    invitations: [],
  };
  await request(app)
    .get('/api/teams')
    .set('Cookie', cookie)
    .expect(200, { teams });
  await request(app)
    .get(`/api/teams/${team.id}`)
    .set('Cookie', cookie)
    .expect(200, { team });
  await request(app).get('/api/me').set('Cookie', cookie).expect(200, expected);
  await request(app)
    .patch('/api/me')
    .set('Origin', authOrigin)
    .set('Cookie', cookie)
    .send({})
    .expect(200, expected);

  const name = 'Updated Member';
  await request(app)
    .patch('/api/me')
    .set('Origin', authOrigin)
    .set('Cookie', cookie)
    .send({ name })
    .expect(200, {
      ...expected,
      user: { ...expected.user, name },
      team: {
        ...expected.team,
        members: [team.members[0], { ...team.members[1], name }],
      },
    });
});
