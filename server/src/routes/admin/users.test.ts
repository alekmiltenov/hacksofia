import { randomUUID } from 'node:crypto';
import { betterAuth } from 'better-auth';
import { testUtils } from 'better-auth/plugins';
import request from 'supertest';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { app } from '../../app.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { auth } from '../../lib/auth.js';
import { db } from '../../lib/db.js';
import { TERMS_VERSION } from '../../schemas/profile.js';
import { hasError } from '../../../test/has-error.js';

const testAuth = betterAuth({ ...auth.options, plugins: [testUtils()] });
const ids = [randomUUID(), randomUUID(), randomUUID(), randomUUID()];
const [adminId, masterId, memberId, newcomerId] = ids;
const teamId = randomUUID();
const path = '/api/admin/users';
const adminEmail = `admin-${adminId}@example.com`;
const profile: Partial<Prisma.UserCreateInput> = {
  school: 'Sofia High School',
  grade: '11',
  skills: ['backend', 'design'],
  github: 'octocat',
  bio: 'Likes hackathons.',
  avatar: null,
  tshirtSize: 'M',
  termsVersion: TERMS_VERSION,
  termsAcceptedAt: '2026-12-15T10:00:00.000Z',
  allergiesConsentAt: '2026-12-15T10:00:00.000Z',
  allergies: 'Peanuts',
  phone: '+359888123456',
  locale: 'en',
};

beforeEach(() => {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockRejectedValue(new Error('Unexpected provider request')),
  );
});

afterEach(async () => {
  vi.unstubAllGlobals();
  await db.team.deleteMany({ where: { id: teamId } });
  await db.user.deleteMany({ where: { id: { in: ids } } });
});

it('rejects a visitor and an invalid session', async () => {
  await request(app)
    .get(path)
    .expect('Cache-Control', 'no-store')
    .expect(401)
    .expect(hasError('not_logged_in'));

  const cookie = await signIn(adminId, { email: adminEmail, role: 'admin' });
  await request(app)
    .get(path)
    .set('Cookie', `${cookie}invalid`)
    .expect(401)
    .expect(hasError('not_logged_in'));
});

it('rejects a participant', async () => {
  const cookie = await signIn(adminId, { email: adminEmail });
  await request(app)
    .get(path)
    .set('Cookie', cookie)
    .expect(403)
    .expect(hasError('forbidden'));
});

it('lists users with private fields, teams and completeness for an admin', async () => {
  const cookie = await signIn(adminId, { email: adminEmail, role: 'admin' });
  await signIn(memberId, {
    ...profile,
    email: `member-${memberId}@example.com`,
  });
  await signIn(newcomerId, { email: `new-${newcomerId}@example.com` });
  const team = { id: teamId, name: `Team ${teamId.slice(0, 8)}` };
  await db.$transaction([
    db.team.create({
      data: { ...team, leaderId: memberId, inviteToken: randomUUID() },
    }),
    db.user.update({ where: { id: memberId }, data: { teamId } }),
  ]);

  const response = await request(app)
    .get(path)
    .set('Cookie', cookie)
    .expect('Cache-Control', 'no-store')
    .expect(200);

  const { users } = response.body as {
    users: { id: string; createdAt: string }[];
  };
  const member = users.find(({ id }) => id === memberId);
  const newcomer = users.find(({ id }) => id === newcomerId);
  expect(member).toEqual({
    id: memberId,
    name: 'Test User',
    email: `member-${memberId}@example.com`,
    ...profile,
    role: 'participant',
    teamId: team.id,
    teamName: team.name,
    createdAt: expect.any(String) as unknown,
    isProfileComplete: true,
  });
  expect(newcomer).toMatchObject({
    teamId: null,
    teamName: null,
    school: null,
    skills: [],
    isProfileComplete: false,
  });
  const created = users.map(({ createdAt }) => createdAt);
  expect(created).toEqual([...created].sort());
  expect(JSON.stringify(users)).not.toMatch(
    /sessions|accounts|token|password|emailVerified|image/i,
  );
});

it('lets the verified master admin see private fields', async () => {
  const cookie = await signIn(masterId, {
    ...profile,
    email: 'master@example.com',
    emailVerified: true,
  });
  const response = await request(app)
    .get(path)
    .set('Cookie', cookie)
    .expect(200);
  const { users } = response.body as { users: unknown[] };
  expect(users).toContainEqual(
    expect.objectContaining({
      id: masterId,
      role: 'master_admin',
      phone: profile.phone,
      tshirtSize: profile.tshirtSize,
      allergies: profile.allergies,
    }),
  );
});

it('rejects query parameters and request bodies', async () => {
  const cookie = await signIn(adminId, { email: adminEmail, role: 'admin' });
  await request(app)
    .get(`${path}?email=a`)
    .set('Cookie', cookie)
    .expect(400)
    .expect(hasError('validation_failed'));
  await request(app)
    .get(path)
    .set('Cookie', cookie)
    .type('application/json')
    .send('{}')
    .expect(400)
    .expect(hasError('validation_failed'));
});

async function signIn(
  userId: string,
  user: Partial<Prisma.UserCreateInput> & { email: string },
) {
  await db.user.create({
    data: { emailVerified: true, name: 'Test User', ...user, id: userId },
  });
  const { test } = await testAuth.$context;
  const { cookies } = await test.login({ userId });
  const [cookie] = cookies;
  return `${cookie.name}=${cookie.value}`;
}
