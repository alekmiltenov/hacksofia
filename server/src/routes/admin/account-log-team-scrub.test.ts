import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { adminCookie, adminId, write } from '../../../test/admin-users.js';
import { email, signInByEmail, subject } from '../../../test/google-sign-in.js';
import { app } from '../../app.js';
import { authOrigin } from '../../lib/auth.js';
import { db } from '../../lib/db.js';

const project = {
  projectTitle: 'Demo',
  projectDescription: 'A demo project',
  websiteUrl: 'https://demo.example.com',
  stack: ['TypeScript'],
  openRoles: ['Designer'],
};
const deletedProject = {
  title: '[deleted]',
  description: '[deleted]',
  repoUrl: '[deleted]',
  websiteUrl: '[deleted]',
};

let userId: string;
let userCookie: string;
let handle: string;
let tag: string;

beforeEach(async () => {
  userCookie = await signInByEmail(email);
  userId = (await db.user.findUniqueOrThrow({ where: { email } })).id;
  tag = subject.slice(0, 8);
  handle = `scrub${tag}`;
  await write('patch', userId).send({ github: handle }).expect(200);
});

afterEach(async () => {
  await db.team.deleteMany({ where: { name: { contains: tag } } });
});

it('scrubs the project of a solo team deleted with the account', async () => {
  const soloId = await createTeam(`Solo ${tag}`, userId);
  await patchTeam(soloId, { repoUrl: `https://github.com/${handle}/demo` });

  await write('delete', userId).expect(204);

  const soloLogs = await findTeamLogs(soloId);
  expect(soloLogs.map(({ action }) => action)).toEqual([
    'team.create',
    'team.update',
    'team.delete',
  ]);
  expect(JSON.stringify(soloLogs)).not.toContain(handle);
  expect(soloLogs[2]).toMatchObject({
    before: {
      id: soloId,
      name: `Solo ${tag}`,
      memberIds: [userId],
      stack: '[deleted]',
      openRoles: '[deleted]',
      project: deletedProject,
    },
    after: null,
  });
  expect(soloLogs[1].after).toMatchObject({ project: deletedProject });
});

it('keeps the project of a team that still has other members', async () => {
  const sharedId = await shareTeamWithUser();
  const before = await findTeamLogs(sharedId);

  await write('delete', userId).expect(204);

  expect(await findTeamLogs(sharedId)).toEqual(before);
  expect(before[1].after).toMatchObject({
    project: { repoUrl: `https://github.com/${handle}/demo` },
  });
});

it('also scrubs the solo team when the user deletes their own account', async () => {
  const soloId = await createTeam(`Solo ${tag}`, userId);
  await patchTeam(soloId, { repoUrl: `https://github.com/${handle}/demo` });

  await request(app)
    .delete('/api/me')
    .set('Cookie', userCookie)
    .set('Origin', authOrigin)
    .expect(204);

  const soloLogs = await findTeamLogs(soloId);
  expect(soloLogs).toHaveLength(2);
  expect(JSON.stringify(soloLogs)).not.toContain(handle);
});

it('scrubs a solo team deleted earlier when an admin moved its member', async () => {
  const soloId = await createTeam(`Solo ${tag}`, userId);
  await patchTeam(soloId, { repoUrl: `https://github.com/${handle}/demo` });
  const sharedId = await shareTeamWithUser();
  const sharedLogs = await findTeamLogs(sharedId);

  await write('delete', userId).expect(204);

  const soloLogs = await findTeamLogs(soloId);
  expect(soloLogs.map(({ action }) => action)).toEqual([
    'team.create',
    'team.update',
    'team.delete',
  ]);
  expect(JSON.stringify(soloLogs)).not.toContain(handle);
  expect(soloLogs[2].before).toMatchObject({
    id: soloId,
    memberIds: [userId],
    project: deletedProject,
  });
  expect(await findTeamLogs(sharedId)).toEqual(sharedLogs);
});

it('scrubs an earlier solo team when the user deletes their own account', async () => {
  const soloId = await createTeam(`Solo ${tag}`, userId);
  await patchTeam(soloId, { repoUrl: `https://github.com/${handle}/demo` });
  await shareTeamWithUser();

  await request(app)
    .delete('/api/me')
    .set('Cookie', userCookie)
    .set('Origin', authOrigin)
    .expect(204);

  expect(JSON.stringify(await findTeamLogs(soloId))).not.toContain(handle);
});

it('keeps the project of a team deleted while it had two members', async () => {
  const sharedId = await shareTeamWithUser();
  await request(app)
    .delete(`/api/admin/teams/${sharedId}`)
    .set('Cookie', adminCookie)
    .set('Origin', authOrigin)
    .expect(204);
  const before = await findTeamLogs(sharedId);

  await write('delete', userId).expect(204);

  expect(await findTeamLogs(sharedId)).toEqual(before);
  expect(JSON.stringify(before)).toContain(handle);
});

it('keeps an empty snapshot empty', async () => {
  const soloId = await createTeam(`Solo ${tag}`, userId);
  await db.adminLog.create({
    data: {
      adminId,
      action: 'team.update',
      targetType: 'team',
      targetId: soloId,
      before: {},
      after: { project: { title: 'Demo' } },
    },
  });

  await write('delete', userId).expect(204);

  expect(await findTeamLogs(soloId)).toContainEqual(
    expect.objectContaining({
      before: {},
      after: { project: { title: '[deleted]' } },
    }),
  );
});

async function shareTeamWithUser() {
  const leaderId = randomUUID();
  await db.user.create({
    data: { id: leaderId, email: `${subject}-leader@example.com`, name: 'L' },
  });
  const sharedId = await createTeam(`Shared ${tag}`, leaderId);
  await patchTeam(sharedId, { repoUrl: `https://github.com/${handle}/demo` });
  await request(app)
    .post(`/api/admin/teams/${sharedId}/members`)
    .set('Cookie', adminCookie)
    .set('Origin', authOrigin)
    .send({ userId, deletesTeam: true })
    .expect(200);
  return sharedId;
}

async function createTeam(name: string, leaderId: string) {
  const response = await request(app)
    .post('/api/admin/teams')
    .set('Cookie', adminCookie)
    .set('Origin', authOrigin)
    .send({ name, leaderId })
    .expect(201);
  return (response.body as { team: { id: string } }).team.id;
}

function patchTeam(id: string, links: { repoUrl: string }) {
  return request(app)
    .patch(`/api/admin/teams/${id}`)
    .set('Cookie', adminCookie)
    .set('Origin', authOrigin)
    .send({ ...project, ...links })
    .expect(200);
}

function findTeamLogs(targetId: string) {
  return db.adminLog.findMany({
    where: { adminId, targetId },
    orderBy: { createdAt: 'asc' },
  });
}
