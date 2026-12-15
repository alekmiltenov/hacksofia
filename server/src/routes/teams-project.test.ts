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
const profile = {
  name: 'Participant',
  school: 'Example School',
  grade: '10',
  skills: ['backend'],
};
type TeamBody = {
  team: { name: string; project: Record<string, string | null> };
};
const emptyProject = {
  title: null,
  description: null,
  repoUrl: null,
  websiteUrl: null,
  snapshotSha: null,
  snapshotAt: null,
};
let teamId: string;
let teamName: string;
let leader: Awaited<ReturnType<typeof createUser>>;
let member: typeof leader;

beforeEach(async () => {
  leader = await createUser();
  member = await createUser();
  teamId = `${prefix}-${randomUUID()}`;
  teamName = `Team ${randomUUID().slice(0, 8)}`;
  await db.$transaction(async (tx) => {
    await tx.team.create({
      data: {
        id: teamId,
        name: teamName,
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

it('lets any member edit the project and shows it publicly', async () => {
  const fields = {
    projectTitle: 'Smart Bin',
    projectDescription: 'Sorts waste.\nSecond line.',
    repoUrl: 'https://github.com/hack-sofia/smart_bin.v2',
    websiteUrl: 'https://smart-bin.example/demo?x=1',
  };
  const project = {
    title: fields.projectTitle,
    description: fields.projectDescription,
    repoUrl: fields.repoUrl,
    websiteUrl: fields.websiteUrl,
    snapshotSha: null,
    snapshotAt: null,
  };
  const response = await patch(member.cookie, fields).expect(200);
  expect((response.body as TeamBody).team).toMatchObject({
    id: teamId,
    project,
  });
  await request(app)
    .get(`/api/teams/${teamId}`)
    .expect(200)
    .expect(({ body }: { body: TeamBody }) =>
      expect(body.team.project).toEqual(project),
    );
  await request(app)
    .get('/api/teams')
    .expect(200)
    .expect(
      ({
        body,
      }: {
        body: { teams: (TeamBody['team'] & { id: string })[] };
      }) => {
        expect(body.teams.find(({ id }) => id === teamId)?.project).toEqual(
          project,
        );
      },
    );
  await request(app)
    .get('/api/me')
    .set('Cookie', leader.cookie)
    .expect(200)
    .expect(({ body }: { body: TeamBody }) =>
      expect(body.team.project).toEqual(project),
    );
  await patch(leader.cookie, { projectTitle: 'Leader edit' }).expect(200);
});

it('keeps omitted fields and clears fields set to null', async () => {
  await patch(member.cookie, {
    projectTitle: 'Title',
    projectDescription: 'Description',
  }).expect(200);
  await patch(member.cookie, { repoUrl: 'https://github.com/a/b' })
    .expect(200)
    .expect(({ body }: { body: TeamBody }) =>
      expect(body.team.project).toEqual({
        ...emptyProject,
        title: 'Title',
        description: 'Description',
        repoUrl: 'https://github.com/a/b',
      }),
    );
  await patch(member.cookie, { projectTitle: null, repoUrl: null })
    .expect(200)
    .expect(({ body }: { body: TeamBody }) =>
      expect(body.team.project).toEqual({
        ...emptyProject,
        description: 'Description',
      }),
    );
  expect(
    await db.team.findUniqueOrThrow({ where: { id: teamId } }),
  ).toMatchObject({
    projectTitle: null,
    projectDescription: 'Description',
    repoUrl: null,
  });
});

it('trims text and accepts values at the length limits', async () => {
  await patch(member.cookie, {
    projectTitle: ` ${'🧩'.repeat(40)} `,
    projectDescription: `  ${'a'.repeat(2000)}\n`,
  })
    .expect(200)
    .expect(({ body }: { body: TeamBody }) => {
      expect(body.team.project.title).toBe('🧩'.repeat(40));
      expect(body.team.project.description).toBe('a'.repeat(2000));
    });
});

it('counts title and description length in code points', async () => {
  await patch(member.cookie, {
    projectTitle: '🧩'.repeat(80),
    projectDescription: '🧩'.repeat(2000),
  }).expect(200);
  const response = await patch(member.cookie, {
    projectTitle: '🧩'.repeat(81),
    projectDescription: '🧩'.repeat(2001),
  }).expect(400);
  expect((response.body as { fields: object }).fields).toEqual({
    projectTitle: 'too_long',
    projectDescription: 'too_long',
  });
});

it('rejects non-members, including admins, without saving', async () => {
  const [outsider, admin] = await Promise.all([
    createUser(),
    createUser({ role: 'admin' }),
  ]);
  for (const { cookie } of [outsider, admin]) {
    await patch(cookie, { projectTitle: 'Hijack' })
      .expect(403)
      .expect(hasError('forbidden'));
  }
  expect(
    await db.team.findUniqueOrThrow({ where: { id: teamId } }),
  ).toMatchObject({ projectTitle: null });
});

it('lets only the leader rename, and saves nothing from a rejected request', async () => {
  await patch(member.cookie, { name: 'Renamed', projectTitle: 'Nope' })
    .expect(403)
    .expect(hasError('forbidden'));
  expect(
    await db.team.findUniqueOrThrow({ where: { id: teamId } }),
  ).toMatchObject({ name: teamName, projectTitle: null });
  await patch(leader.cookie, { name: 'Renamed', projectTitle: 'Yes' })
    .expect(200)
    .expect(({ body }: { body: TeamBody }) => {
      expect(body.team).toMatchObject({ name: 'Renamed' });
      expect(body.team.project.title).toBe('Yes');
    });
});

it('returns 404 for an unknown team and 401 without a session', async () => {
  await patch(member.cookie, { projectTitle: 'T' }, randomUUID())
    .expect(404)
    .expect(hasError('not_found'));
  await patch(member.cookie, { projectTitle: 'T' })
    .unset('Cookie')
    .expect(401)
    .expect(hasError('not_logged_in'));
});

it.each([
  ['empty body', {}],
  ['unknown field', { projectTitle: 'T', mentorId: 'x' }],
  ['wrong type', { projectTitle: 5 }],
  ['empty title', { projectTitle: '  ' }],
  ['title over 80', { projectTitle: 'a'.repeat(81) }],
  ['title with NUL', { projectTitle: 'a\u0000b' }],
  ['description over 2000', { projectDescription: 'a'.repeat(2001) }],
  ['description with lone surrogate', { projectDescription: 'a\ud800' }],
  ['empty repo', { repoUrl: '' }],
  ['http repo', { repoUrl: 'http://github.com/a/b' }],
  ['other host', { repoUrl: 'https://gitlab.com/a/b' }],
  ['host suffix', { repoUrl: 'https://github.com.evil.example/a/b' }],
  ['subdomain', { repoUrl: 'https://www.github.com/a/b' }],
  ['owner only', { repoUrl: 'https://github.com/a' }],
  ['trailing slash', { repoUrl: 'https://github.com/a/b/' }],
  ['extra path', { repoUrl: 'https://github.com/a/b/tree/main' }],
  ['repo query', { repoUrl: 'https://github.com/a/b?tab=readme' }],
  ['repo fragment', { repoUrl: 'https://github.com/a/b#readme' }],
  ['owner with leading hyphen', { repoUrl: 'https://github.com/-a/b' }],
  ['owner with double hyphen', { repoUrl: 'https://github.com/a--b/c' }],
  ['owner over 39', { repoUrl: `https://github.com/${'a'.repeat(40)}/b` }],
  ['repo over 100', { repoUrl: `https://github.com/a/${'b'.repeat(101)}` }],
  ['repo dot', { repoUrl: 'https://github.com/a/..' }],
  ['repo with space', { repoUrl: 'https://github.com/a/b c' }],
  ['http website', { websiteUrl: 'http://example.com' }],
  ['javascript website', { websiteUrl: 'javascript:alert(1)' }],
  ['website without slashes', { websiteUrl: 'https:example.com' }],
  ['website without host', { websiteUrl: 'https://' }],
  ['website with space', { websiteUrl: 'https://exa mple.com' }],
  ['website with newline', { websiteUrl: 'https://example.com/a\nb' }],
])('rejects %s', async (_, body) => {
  const response = await patch(member.cookie, body).expect(400);
  expect(response.body).toMatchObject({ error: 'validation_failed' });
  expect(
    await db.team.findUniqueOrThrow({ where: { id: teamId } }),
  ).toMatchObject({
    projectTitle: null,
    projectDescription: null,
    repoUrl: null,
    websiteUrl: null,
  });
});

it('reports the invalid field names', async () => {
  const response = await patch(member.cookie, {
    projectTitle: 'a'.repeat(81),
    repoUrl: 'https://github.com/a',
  }).expect(400);
  expect((response.body as { fields: object }).fields).toEqual({
    projectTitle: 'too_long',
    repoUrl: 'invalid',
  });
});

it('returns 400 for a website with a NUL, not a server error', async () => {
  const response = await patch(member.cookie, {
    websiteUrl: 'https://example.com/\u0000',
  }).expect(400);
  expect(response.body).toMatchObject({
    error: 'validation_failed',
    fields: { websiteUrl: 'invalid' },
  });
});

async function createUser(overrides: { role?: 'admin' } = {}) {
  const id = `${prefix}-${randomUUID()}`;
  await db.user.create({
    data: {
      ...profile,
      id,
      email: `${id}@example.com`,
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

function patch(cookie: string, body: object, id: string = teamId) {
  return request(app)
    .patch(`/api/teams/${id}`)
    .set('Cookie', cookie)
    .set('Origin', authOrigin)
    .send(body);
}
