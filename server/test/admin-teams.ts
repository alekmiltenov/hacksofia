import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { afterEach, beforeEach } from 'vitest';
import { app } from '../src/app.js';
import { authOrigin } from '../src/lib/auth.js';
import { db } from '../src/lib/db.js';
import { loginCookie } from './login.js';

export const teamId = randomUUID();
export const [adminId, leaderId, memberId, candidateId] = [
  'admin',
  'leader',
  'member',
  'candidate',
].map((name) => `${teamId}-${name}`);
const userIds = [adminId, leaderId, memberId, candidateId];
export const teamsPath = '/api/admin/teams';
export const teamPath = `${teamsPath}/${teamId}`;
export const teamName = 'Admin team fixture';
export let adminCookie: string;

export function setupAdminTeams() {
  beforeEach(async () => {
    for (const id of userIds) {
      await db.user.create({
        data: {
          id,
          name: 'Test user',
          email: `${id}@example.com`,
          role: id === adminId ? 'admin' : 'participant',
        },
      });
    }
    await db.$transaction(async (tx) => {
      await tx.team.create({
        data: {
          id: teamId,
          name: teamName,
          leaderId,
          inviteToken: teamId,
          projectTitle: 'Original project',
        },
      });
      await tx.user.updateMany({
        where: { id: { in: [leaderId, memberId] } },
        data: { teamId },
      });
    });
    adminCookie = await loginCookie(adminId);
  });

  afterEach(async () => {
    await db.$transaction([
      db.adminLog.deleteMany({ where: { adminId } }),
      db.team.deleteMany({ where: { leaderId: { in: userIds } } }),
      db.mentor.deleteMany({ where: { id: { startsWith: teamId } } }),
      db.track.deleteMany({ where: { id: teamId } }),
      db.user.deleteMany({ where: { id: { in: userIds } } }),
    ]);
  });
}

export function write(
  method: 'post' | 'patch' | 'delete',
  path: string,
  cookie = adminCookie,
) {
  return request(app)
    [method](path)
    .set('Origin', authOrigin)
    .set('Cookie', cookie);
}
