import { randomUUID } from 'node:crypto';
import { betterAuth } from 'better-auth';
import { testUtils } from 'better-auth/plugins';
import request from 'supertest';
import { afterEach, beforeEach, expect, vi } from 'vitest';
import { app } from '../src/app.js';
import { auth, authOrigin } from '../src/lib/auth.js';
import { db } from '../src/lib/db.js';

const testAuth = betterAuth({ ...auth.options, plugins: [testUtils()] });
export const teamId = randomUUID();
export const otherTeamId = randomUUID();
export const teamName = 'Join request test';
export const [leaderId, requesterId, otherLeaderId] = [
  'leader',
  'requester',
  'other',
].map((name) => `${teamId}-${name}`);
export const path = `/api/teams/${teamId}/join-requests`;
export const send = vi.fn<typeof fetch>();
export const profile = {
  name: 'Participant Name',
  school: 'School Name',
  grade: '10',
  skills: ['backend'],
  github: null,
  bio: null,
  avatar: null,
};

export function setupJoinRequestTests() {
  beforeEach(async () => {
    vi.stubGlobal(
      'fetch',
      send.mockReset().mockResolvedValue(new Response(null, { status: 201 })),
    );
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('RESEND_API_KEY', 'test-key');
    vi.stubEnv('EMAIL_FROM', 'notifications@example.com');
    await db.$transaction(async (tx) => {
      await tx.user.createMany({
        data: [leaderId, requesterId, otherLeaderId].map((id) => ({
          ...profile,
          id,
          email: `${id}@example.com`,
          phone: '+359888888888',
          tshirtSize: 'M',
          allergies: 'Nuts',
          locale: id === requesterId ? 'en' : 'bg',
        })),
      });
      await tx.team.createMany({
        data: [
          { id: teamId, leaderId, name: teamName, inviteToken: teamId },
          {
            id: otherTeamId,
            leaderId: otherLeaderId,
            name: 'Other join request test',
            inviteToken: otherTeamId,
          },
        ],
      });
      await tx.user.update({ where: { id: leaderId }, data: { teamId } });
      await tx.user.update({
        where: { id: otherLeaderId },
        data: { teamId: otherTeamId },
      });
    });
  });

  afterEach(async () => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    await db.$transaction([
      db.team.deleteMany({ where: { leaderId: { startsWith: teamId } } }),
      db.user.deleteMany({ where: { id: { startsWith: teamId } } }),
    ]);
  });
}

export async function login(userId: string) {
  const { test } = await testAuth.$context;
  const {
    cookies: [session],
  } = await test.login({ userId });
  return `${session.name}=${session.value}`;
}

export function post(url: string, cookie: string) {
  return request(app).post(url).set('Cookie', cookie).set('Origin', authOrigin);
}

export function decision(id: string, action: 'accept' | 'decline' | 'cancel') {
  return `/api/join-requests/${id}/${action}`;
}

export function hasError(error: string) {
  return ({ body }: { body: unknown }) => expect(body).toMatchObject({ error });
}
