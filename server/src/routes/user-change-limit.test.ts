import { randomUUID } from 'node:crypto';
import { betterAuth } from 'better-auth';
import { testUtils } from 'better-auth/plugins';
import request from 'supertest';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { app } from '../app.js';
import { auth, authOrigin } from '../lib/auth.js';
import { db } from '../lib/db.js';

const testAuth = betterAuth({ ...auth.options, plugins: [testUtils()] });
const userIds = [randomUUID(), randomUUID()];
const leavePath = `/api/teams/${randomUUID()}/leave`;
let cookies: string[];

beforeAll(async () => {
  await db.user.createMany({
    data: userIds.map((id) => ({
      id,
      name: id,
      email: `${id}@example.com`,
    })),
  });
  const { test } = await testAuth.$context;
  cookies = await Promise.all(
    userIds.map(async (userId) => {
      const {
        cookies: [session],
      } = await test.login({ userId });
      return `${session.name}=${session.value}`;
    }),
  );
});

afterAll(async () => {
  await db.user.deleteMany({ where: { id: { in: userIds } } });
});

it('counts a person’s changes together, wherever they are made, and leaves others alone', async () => {
  const [first, second] = cookies;
  const patchMe = (cookie: string) =>
    request(app)
      .patch('/api/me')
      .set('Origin', authOrigin)
      .set('Cookie', cookie)
      .send({ name: 'Same Name' });
  const leave = (cookie: string) =>
    request(app)
      .post(leavePath)
      .set('Origin', authOrigin)
      .set('Cookie', cookie);

  for (let count = 0; count < 30; count++) {
    await patchMe(first).expect(200);
    await leave(first).expect(404);
  }
  for (const response of [patchMe(first), leave(first)]) {
    await response
      .expect(429)
      .expect('Cache-Control', 'no-store')
      .expect('Retry-After', /^\d+$/)
      .expect(({ body }) => {
        expect(body).toMatchObject({ error: 'too_many_requests' });
      });
  }
  await patchMe(second).expect(200);
  await leave(second).expect(404);
});

it('answers 401 without a session and counts it towards nobody', async () => {
  for (let count = 0; count < 61; count++) {
    await request(app).patch('/api/me').expect(401);
    await request(app).post(leavePath).expect(401);
  }
});
