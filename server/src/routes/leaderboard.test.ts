import { randomUUID } from 'node:crypto';
import { betterAuth } from 'better-auth';
import { testUtils } from 'better-auth/plugins';
import request from 'supertest';
import { afterAll, expect, it } from 'vitest';
import { app } from '../app.js';
import { auth, authOrigin } from '../lib/auth.js';
import { db } from '../lib/db.js';

const testAuth = betterAuth({ ...auth.options, plugins: [testUtils()] });
const leaderId = randomUUID();
const team = {
  id: randomUUID(),
  name: 'Leaderboard team',
  projectTitle: 'Project title',
  repoUrl: 'https://github.com/example/project',
};
const path = '/api/leaderboard';

afterAll(async () => {
  await db.adminLog.deleteMany({ where: { adminId: leaderId } });
  await db.settings.deleteMany({ where: { id: 1 } });
  await db.team.deleteMany({ where: { id: team.id } });
  await db.user.deleteMany({ where: { id: leaderId } });
});

it('rejects unexpected query parameters and request bodies', async () => {
  await request(app).get(`${path}?published=true`).expect(400);
  await request(app).get(path).send({}).expect(400);
});

it('hides drafts, publishes only public team fields in display order, and honors unpublishing', async () => {
  await createTeam();
  const second = await db.result.create({
    data: { teamId: team.id, order: 2, awardEn: 'Sponsor award' },
  });
  const first = await db.result.create({
    data: { teamId: team.id, order: 1, place: 1, note: '97' },
  });
  await request(app)
    .get(path)
    .expect('Cache-Control', 'no-store')
    .expect(200, { published: false });

  const { test } = await testAuth.$context;
  const {
    cookies: [cookie],
  } = await test.login({ userId: leaderId });
  const admin = request
    .agent(app)
    .set('Cookie', `${cookie.name}=${cookie.value}`)
    .set('Origin', authOrigin);
  await admin
    .patch('/api/admin/settings')
    .send({ leaderboardPublished: true })
    .expect(200);
  await request(app)
    .get(path)
    .expect('Cache-Control', 'no-store')
    .expect(200, {
      published: true,
      results: [
        { ...first, team },
        { ...second, team },
      ],
    });

  await admin
    .patch('/api/admin/settings')
    .send({ leaderboardPublished: false })
    .expect(200);
  await request(app).get(path).expect(200, { published: false });
  expect(await db.result.count({ where: { teamId: team.id } })).toBe(2);
  await admin
    .patch('/api/admin/settings')
    .send({ leaderboardPublished: true })
    .expect(200);
  await db.team.delete({ where: { id: team.id } });
  expect(await db.result.count({ where: { teamId: team.id } })).toBe(0);
  await request(app).get(path).expect(200, { published: true, results: [] });
});

async function createTeam() {
  await db.user.create({
    data: {
      id: leaderId,
      email: `${leaderId}@example.com`,
      name: 'Organizer',
      role: 'admin',
      phone: '+359888000111',
      allergies: 'Nuts',
      tshirtSize: 'M',
    },
  });
  await db.$transaction(async (tx) => {
    await tx.team.create({
      data: {
        ...team,
        leaderId,
        inviteToken: randomUUID(),
        projectDescription: 'Project description',
      },
    });
    await tx.user.update({
      where: { id: leaderId },
      data: { teamId: team.id },
    });
  });
}
