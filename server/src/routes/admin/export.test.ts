import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { app } from '../../app.js';
import type { User } from '../../generated/prisma/client.js';
import { db } from '../../lib/db.js';
import { hasError } from '../../../test/has-error.js';
import { loginCookie } from '../../../test/login.js';

const runId = randomUUID();
const adminId = `admin-${runId}`;
const leaderId = `leader-${runId}`;
const memberId = `member-${runId}`;
const masterId = `master-${runId}`;
const teamId = randomUUID();
const trackId = randomUUID();
const mentorId = randomUUID();
const files = ['participants.csv', 'teams.csv'];
const createdAt = new Date('2027-01-05T10:00:00.000Z');

beforeEach(() => {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockRejectedValue(new Error('Unexpected provider request')),
  );
});

afterEach(async () => {
  vi.unstubAllGlobals();
  await db.team.deleteMany({ where: { id: teamId } });
  await db.$transaction([
    db.user.deleteMany({
      where: { id: { in: [adminId, leaderId, memberId, masterId] } },
    }),
    db.track.deleteMany({ where: { id: trackId } }),
    db.mentor.deleteMany({ where: { id: mentorId } }),
  ]);
});

it.each(files)('rejects a visitor on %s', async (file) => {
  await request(app)
    .get(`/api/admin/export/${file}`)
    .expect('Cache-Control', 'no-store')
    .expect(401)
    .expect(hasError('not_logged_in'));
});

it.each(files)('rejects a participant on %s', async (file) => {
  const cookie = await signIn('participant');
  await request(app)
    .get(`/api/admin/export/${file}`)
    .set('Cookie', cookie)
    .expect(403)
    .expect(hasError('forbidden'));
});

it.each(files)('rejects a query and a body on %s', async (file) => {
  const cookie = await signIn('admin');
  const path = `/api/admin/export/${file}`;
  await request(app)
    .get(`${path}?filter=all`)
    .set('Cookie', cookie)
    .expect(400)
    .expect(hasError('validation_failed'));
  await request(app)
    .get(path)
    .set('Cookie', cookie)
    .send({ filter: 'all' })
    .expect(400)
    .expect(hasError('validation_failed'));
});

it('exports participants with private fields, quoting and Cyrillic', async () => {
  const cookie = await signIn('admin');
  await createTeam();

  const response = await request(app)
    .get('/api/admin/export/participants.csv')
    .set('Cookie', cookie)
    .expect(200)
    .expect('Content-Type', 'text/csv; charset=utf-8')
    .expect('Content-Disposition', 'attachment; filename="participants.csv"')
    .expect('Cache-Control', 'no-store');

  expect(response.text.charCodeAt(0)).toBe(0xfeff);
  expect(response.text.slice(1)).toMatch(
    /^name,email,school,grade,skills,github,bio,tshirtSize,allergies,phone,locale,team,createdAt\r\n/,
  );
  expect(response.text).toContain(
    [
      '"Иван, ""Иванов"""',
      `${memberId}@example.com`,
      '"СУ\n""Св. Климент"""',
      '12',
      '"frontend, backend"',
      'ivan',
      "'=1+1",
      'XL',
      'peanuts',
      "'+359888123456",
      'en',
      'Екип Алфа',
      createdAt.toISOString(),
    ].join(',') + '\r\n',
  );
});

it('leaves out the admins and the master admin', async () => {
  const cookie = await signIn('admin');
  await createTeam();
  // The master admin is stored as a participant: only the email makes them the master admin
  await db.user.create({
    data: {
      id: masterId,
      name: 'Master Person',
      email: 'master@example.com',
      emailVerified: true,
      role: 'participant',
    },
  });

  const response = await request(app)
    .get('/api/admin/export/participants.csv')
    .set('Cookie', cookie)
    .expect(200);

  expect(response.text).toContain(`${memberId}@example.com`);
  expect(response.text).not.toContain(`${adminId}@example.com`);
  expect(response.text).not.toContain('master@example.com');
});

it('exports teams with leader, members, track, mentor and project', async () => {
  const cookie = await signIn('admin');
  await createTeam();

  const response = await request(app)
    .get('/api/admin/export/teams.csv')
    .set('Cookie', cookie)
    .expect(200)
    .expect('Content-Type', 'text/csv; charset=utf-8')
    .expect('Content-Disposition', 'attachment; filename="teams.csv"')
    .expect('Cache-Control', 'no-store');

  expect(response.text.charCodeAt(0)).toBe(0xfeff);
  expect(response.text.slice(1)).toMatch(
    /^name,leaderName,leaderEmail,memberCount,/,
  );
  expect(response.text).toContain(
    [
      'Екип Алфа',
      'Лидер',
      `${leaderId}@example.com`,
      '2',
      '"Иван, ""Иванов""; Лидер"',
      'Игри',
      'Петър',
      "'@проект",
      '"Ред едно\r\nред две"',
      'https://github.com/example/repo',
      '',
      createdAt.toISOString(),
    ].join(',') + '\r\n',
  );
});

it('quotes semicolon fields and multi-member cells without commas', async () => {
  const cookie = await signIn('admin');
  await db.$transaction(async (tx) => {
    await tx.user.createMany({
      data: [
        {
          id: leaderId,
          name: 'Alice',
          email: `${leaderId}@example.com`,
          bio: 'hi;=SUM(A1:A9)',
          emailVerified: true,
          createdAt,
        },
        {
          id: memberId,
          name: 'Bob',
          email: `${memberId}@example.com`,
          emailVerified: true,
          createdAt,
        },
      ],
    });
    await tx.team.create({
      data: {
        id: teamId,
        name: 'Team Plain',
        leaderId,
        inviteToken: randomUUID(),
        createdAt,
      },
    });
    await tx.user.updateMany({
      where: { id: { in: [leaderId, memberId] } },
      data: { teamId },
    });
  });

  const participants = await request(app)
    .get('/api/admin/export/participants.csv')
    .set('Cookie', cookie)
    .expect(200);
  expect(participants.text).toContain(`,"hi;'=SUM(A1:A9)",`);

  const teams = await request(app)
    .get('/api/admin/export/teams.csv')
    .set('Cookie', cookie)
    .expect(200);
  expect(teams.text).toContain(',2,"Alice; Bob",');
});

it('lists a member with no name by email', async () => {
  const cookie = await signIn('admin');
  await db.$transaction(async (tx) => {
    await tx.user.createMany({
      data: [
        {
          id: leaderId,
          name: 'Alice',
          email: `${leaderId}@example.com`,
          emailVerified: true,
          createdAt,
        },
        {
          id: memberId,
          name: '',
          email: `${memberId}@example.com`,
          emailVerified: true,
          createdAt,
        },
      ],
    });
    await tx.team.create({
      data: {
        id: teamId,
        name: 'Team Plain',
        leaderId,
        inviteToken: randomUUID(),
        createdAt,
      },
    });
    await tx.user.updateMany({
      where: { id: { in: [leaderId, memberId] } },
      data: { teamId },
    });
  });

  const teams = await request(app)
    .get('/api/admin/export/teams.csv')
    .set('Cookie', cookie)
    .expect(200);
  expect(teams.text).toContain(`,2,"${memberId}@example.com; Alice",`);
});

async function createTeam() {
  const profile = {
    school: 'СУ\n"Св. Климент"',
    grade: '12',
    skills: ['frontend', 'backend'],
    github: 'ivan',
    bio: '=1+1',
    tshirtSize: 'XL',
    allergies: 'peanuts',
    phone: '+359888123456',
    emailVerified: true,
    createdAt,
  };
  await db.track.create({ data: { id: trackId, nameBg: 'Игри' } });
  await db.mentor.create({
    data: { id: mentorId, name: 'Петър', expertiseBg: 'Бекенд' },
  });
  await db.$transaction(async (tx) => {
    await tx.user.createMany({
      data: [
        {
          id: leaderId,
          name: 'Лидер',
          email: `${leaderId}@example.com`,
          ...profile,
          bio: null,
        },
        {
          id: memberId,
          name: 'Иван, "Иванов"',
          email: `${memberId}@example.com`,
          ...profile,
        },
      ],
    });
    await tx.team.create({
      data: {
        id: teamId,
        name: 'Екип Алфа',
        leaderId,
        inviteToken: randomUUID(),
        trackId,
        mentorId,
        projectTitle: '@проект',
        projectDescription: 'Ред едно\r\nред две',
        repoUrl: 'https://github.com/example/repo',
        createdAt,
      },
    });
    await tx.user.updateMany({
      where: { id: { in: [leaderId, memberId] } },
      data: { teamId },
    });
  });
}

async function signIn(role: User['role']) {
  await db.user.create({
    data: {
      id: adminId,
      name: 'Organizer',
      email: `${adminId}@example.com`,
      emailVerified: true,
      role,
    },
  });
  return loginCookie(adminId);
}
