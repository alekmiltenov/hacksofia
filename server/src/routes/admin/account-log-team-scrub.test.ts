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

it('scrubs the results of a solo team deleted with the account', async () => {
  const soloId = await createTeam(`Solo ${tag}`, userId);
  await db.result.create({
    data: { teamId: soloId, place: 1, note: `Built by ${handle}`, order: 1 },
  });

  await write('delete', userId).expect(204);

  const soloLogs = await findTeamLogs(soloId);
  expect(soloLogs[soloLogs.length - 1]).toMatchObject({
    action: 'team.delete',
    before: { results: '[deleted]' },
  });
  expect(JSON.stringify(soloLogs)).not.toContain(handle);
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

it('scrubs a team its leader deleted before the account', async () => {
  const soloId = await createTeam(`Solo ${tag}`, userId);
  await patchTeam(soloId, { repoUrl: `https://github.com/${handle}/demo` });
  await asUser('delete', `/api/teams/${soloId}`).expect(204);

  await write('delete', userId).expect(204);

  expect(JSON.stringify(await findTeamLogs(soloId))).not.toContain(handle);
});

it('scrubs a team its only member left before the account', async () => {
  const soloId = await createTeam(`Solo ${tag}`, userId);
  await patchTeam(soloId, { repoUrl: `https://github.com/${handle}/demo` });
  await asUser('post', `/api/teams/${soloId}/leave`).expect(204);

  await write('delete', userId).expect(204);

  expect(JSON.stringify(await findTeamLogs(soloId))).not.toContain(handle);
});

it('scrubs a gone team the log last showed with only the account', async () => {
  const soloId = await createTeam(`Solo ${tag}`, userId);
  const otherId = await addOtherMember(soloId);
  await patchTeam(soloId, { repoUrl: `https://github.com/${handle}/demo` });
  await asAdmin(
    'delete',
    `/api/admin/teams/${soloId}/members/${otherId}`,
  ).expect(204);
  await patchTeam(soloId, { repoUrl: `https://github.com/${handle}/demo` });
  await asUser('delete', `/api/teams/${soloId}`).expect(204);

  await write('delete', userId).expect(204);

  expect(JSON.stringify(await findTeamLogs(soloId))).not.toContain(handle);
});

it('keeps a gone team the log last showed with other members', async () => {
  const soloId = await createTeam(`Solo ${tag}`, userId);
  await addOtherMember(soloId);
  await patchTeam(soloId, { repoUrl: `https://github.com/${handle}/demo` });
  await asUser('delete', `/api/teams/${soloId}`).expect(204);
  const before = await findTeamLogs(soloId);

  await write('delete', userId).expect(204);

  expect(await findTeamLogs(soloId)).toEqual(before);
  expect(JSON.stringify(before)).toContain(handle);
});

it('scrubs a gone team whose other member an admin removed', async () => {
  const soloId = await createTeam(`Solo ${tag}`, userId);
  const otherId = await addOtherMember(soloId);
  await patchTeam(soloId, { repoUrl: `https://github.com/${handle}/demo` });
  await asAdmin(
    'delete',
    `/api/admin/teams/${soloId}/members/${otherId}`,
  ).expect(204);
  await asUser('delete', `/api/teams/${soloId}`).expect(204);

  await write('delete', userId).expect(204);

  expect(JSON.stringify(await findTeamLogs(soloId))).not.toContain(handle);
});

it('scrubs a gone team whose other member an admin moved away', async () => {
  const soloId = await createTeam(`Solo ${tag}`, userId);
  const otherId = await addOtherMember(soloId);
  await patchTeam(soloId, { repoUrl: `https://github.com/${handle}/demo` });
  const thirdId = randomUUID();
  await db.user.create({
    data: { id: thirdId, email: `${subject}-third@example.com`, name: 'T' },
  });
  const movedToId = await createTeam(`Moved ${tag}`, thirdId);
  await asAdmin('post', `/api/admin/teams/${movedToId}/members`)
    .send({ userId: otherId })
    .expect(200);
  await asUser('delete', `/api/teams/${soloId}`).expect(204);

  await write('delete', userId).expect(204);

  expect(JSON.stringify(await findTeamLogs(soloId))).not.toContain(handle);
});

it('keeps a gone team an admin added a member to after its last snapshot', async () => {
  const soloId = await createTeam(`Solo ${tag}`, userId);
  await patchTeam(soloId, { repoUrl: `https://github.com/${handle}/demo` });
  await addOtherMember(soloId);
  await asUser('delete', `/api/teams/${soloId}`).expect(204);
  const before = await findTeamLogs(soloId);

  await write('delete', userId).expect(204);

  expect(await findTeamLogs(soloId)).toEqual(before);
  expect(JSON.stringify(before)).toContain(handle);
});

async function addOtherMember(teamId: string) {
  const otherId = randomUUID();
  await db.user.create({
    data: { id: otherId, email: `${subject}-other@example.com`, name: 'O' },
  });
  await asAdmin('post', `/api/admin/teams/${teamId}/members`)
    .send({ userId: otherId })
    .expect(200);
  return otherId;
}

function asUser(method: 'post' | 'delete', url: string) {
  return request(app)
    [method](url)
    .set('Cookie', userCookie)
    .set('Origin', authOrigin);
}

function asAdmin(method: 'post' | 'delete', url: string) {
  return request(app)
    [method](url)
    .set('Cookie', adminCookie)
    .set('Origin', authOrigin);
}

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
