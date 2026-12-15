import { randomUUID } from 'node:crypto';
import { betterAuth } from 'better-auth';
import { testUtils } from 'better-auth/plugins';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { app } from '../../app.js';
import type { Judge, User } from '../../generated/prisma/client.js';
import { auth, authOrigin } from '../../lib/auth.js';
import { db } from '../../lib/db.js';
import { hasError } from '../../../test/has-error.js';

const testAuth = betterAuth({ ...auth.options, plugins: [testUtils()] });
const userId = randomUUID();
const path = '/api/admin/judges';
const adaData = {
  name: 'Ada',
  company: 'Example Ltd',
  bioBg: 'Биография',
  bioEn: 'Bio',
  photoUrl: 'https://example.com/ada.png',
  isVisible: true,
};

beforeEach(clearData);
afterEach(clearData);

describe('auth and not-found checks', () => {
  it.each([
    ['get', false, undefined],
    ['post', false, { name: 'Ada' }],
    ['patch', true, { name: 'Grace' }],
    ['delete', true, undefined],
  ] as const)(
    '%s rejects a visitor and a participant',
    async (method, needsJudge, body) => {
      const target = needsJudge
        ? `${path}/${(await db.judge.create({ data: { name: 'Ada' } })).id}`
        : path;

      await send(method, target, undefined, body)
        .expect('Cache-Control', 'no-store')
        .expect(401)
        .expect(hasError('not_logged_in'));

      const cookie = await signIn('participant');
      await send(method, target, cookie, body)
        .expect(403)
        .expect(hasError('forbidden'));
    },
  );

  it.each([
    ['patch', { name: 'Ada' }],
    ['delete', undefined],
  ] as const)(
    '%s returns 404 for an unknown judge id',
    async (method, body) => {
      const cookie = await signIn('admin');
      await send(method, `${path}/${randomUUID()}`, cookie, body)
        .expect(404)
        .expect(hasError('not_found'));
    },
  );
});

describe('admin judges CRUD', () => {
  it('GET returns all judges ordered by name while hiding invisible ones from GET /api/judges', async () => {
    const cookie = await signIn('admin');
    const zed = await db.judge.create({
      data: { name: 'Zed', isVisible: false },
    });
    const ada = await db.judge.create({ data: adaData });
    const expectedAda = { id: ada.id, ...adaData };

    await request(app)
      .get(path)
      .set('Cookie', cookie)
      .expect('Cache-Control', 'no-store')
      .expect(200, { judges: [expectedAda, zed] });

    const publicResponse = await request(app).get('/api/judges').expect(200);
    expect(publicResponse.body).toEqual({
      judges: [{ ...expectedAda, isVisible: undefined }],
    });
  });

  it('POST creates a judge with defaults and writes an admin log entry', async () => {
    const cookie = await signIn('admin');
    const res = await send('post', path, cookie, { name: '  Ada Lovelace  ' })
      .expect('Cache-Control', 'no-store')
      .expect(201);

    const { judge } = res.body as { judge: Judge };
    expect(judge).toEqual({
      id: expect.any(String) as string,
      name: 'Ada Lovelace',
      company: null,
      bioBg: null,
      bioEn: null,
      photoUrl: null,
      isVisible: true,
    });
    await expectLog('judge.create', judge.id, null, judge);
  });

  it('POST creates a hidden judge with all fields and omits it from GET /api/judges', async () => {
    const cookie = await signIn('admin');
    const payload = { ...adaData, name: 'Grace Hopper', isVisible: false };
    const res = await send('post', path, cookie, payload).expect(201);

    expect((res.body as { judge: Judge }).judge).toMatchObject(payload);
    await request(app).get('/api/judges').expect(200, { judges: [] });
  });

  it('PATCH updates fields, clears nullable fields, and logs before/after snapshots', async () => {
    const cookie = await signIn('admin');
    const created = await db.judge.create({ data: adaData });
    const patch = {
      name: 'Ada Lovelace',
      company: null,
      bioEn: null,
      isVisible: false,
    };
    const res = await send('patch', `${path}/${created.id}`, cookie, patch)
      .expect('Cache-Control', 'no-store')
      .expect(200);

    const { judge } = res.body as { judge: Judge };
    expect(judge).toEqual({ ...created, ...patch });
    await expectLog('judge.update', created.id, created, judge);
  });

  it('DELETE deletes a judge and writes an admin log entry', async () => {
    const cookie = await signIn('admin');
    const judge = await db.judge.create({
      data: { name: 'Ada', company: 'Example Ltd' },
    });

    await send('delete', `${path}/${judge.id}`, cookie)
      .expect('Cache-Control', 'no-store')
      .expect(204);

    expect(await db.judge.findUnique({ where: { id: judge.id } })).toBeNull();
    await expectLog('judge.delete', judge.id, judge, null);
  });
});

describe('validation', () => {
  it('POST rejects invalid payloads without creating a judge or log entry', async () => {
    const cookie = await signIn('admin');
    const invalidBodies = [
      {},
      { name: 'A' },
      { name: 'x'.repeat(101) },
      { name: 'Ada\0' },
      { name: 'Ada', company: '   ' },
      { name: 'Ada', company: 'x'.repeat(101) },
      { name: 'Ada', bioBg: '' },
      { name: 'Ada', bioBg: 'x'.repeat(1001) },
      { name: 'Ada', bioEn: 'x'.repeat(1001) },
      { name: 'Ada', photoUrl: 'http://example.com/a.png' },
      { name: 'Ada', photoUrl: `https://example.com/${'a'.repeat(500)}` },
      { name: 'Ada', photoUrl: 'https://exam\nple.com/a.png' },
      { name: 'Ada', photoUrl: 'https://example.com/a b.png' },
      { name: 'Ada', photoUrl: 'https://example.com/a\x07.png' },
      { name: 'Ada', photoUrl: 'https://example.com/a\0.png' },
      { name: 'Ada', photoUrl: 'https://example.com/\uD800' },
      { name: 'Ada', unknownField: true },
    ];

    for (const body of invalidBodies) {
      await send('post', path, cookie, body)
        .expect(400)
        .expect(hasError('validation_failed'));
    }

    expect(await db.judge.count()).toBe(0);
    expect(await db.adminLog.count({ where: { adminId: userId } })).toBe(0);
  });

  it.each([
    ['get', '?visible=true', undefined],
    ['get', '', {}],
    ['post', '?extra=1', { name: 'Ada' }],
    ['patch', '/bad.id', { name: 'Grace' }],
    ['patch', '/:id', {}],
    ['patch', '/:id', { name: null }],
    ['delete', '/bad.id', undefined],
    ['delete', '/:id?force=true', undefined],
    ['delete', '/:id', {}],
  ] as const)('%s %s rejects invalid request', async (method, suffix, body) => {
    const cookie = await signIn('admin');
    const resolved = suffix.includes(':id')
      ? suffix.replace(
          ':id',
          (await db.judge.create({ data: { name: 'Ada' } })).id,
        )
      : suffix;

    await send(method, `${path}${resolved}`, cookie, body)
      .expect(400)
      .expect(hasError('validation_failed'));
  });
});

function send(
  method: 'get' | 'post' | 'patch' | 'delete',
  url: string,
  cookie?: string,
  body?: object,
) {
  const req = request(app)[method](url);
  if (method !== 'get') req.set('Origin', authOrigin);
  if (cookie) req.set('Cookie', cookie);
  if (body) req.send(body);
  return req;
}

async function expectLog(
  action: string,
  targetId: string,
  before: Judge | null,
  after: Judge | null,
) {
  const logs = await db.adminLog.findMany({ where: { adminId: userId } });
  expect(logs).toHaveLength(1);
  expect(logs[0]).toMatchObject({
    adminId: userId,
    action,
    targetType: 'judge',
    targetId,
    before,
    after,
  });
}

async function clearData() {
  await db.$transaction([
    db.adminLog.deleteMany({ where: { adminId: userId } }),
    db.user.deleteMany({ where: { id: userId } }),
    db.judge.deleteMany(),
  ]);
}

async function signIn(role: User['role']): Promise<string> {
  await db.user.create({
    data: {
      id: userId,
      email: `${userId}@example.com`,
      emailVerified: true,
      name: 'Test User',
      role,
    },
  });
  const { test } = await testAuth.$context;
  const { cookies } = await test.login({ userId });
  const [cookie] = cookies;
  return `${cookie.name}=${cookie.value}`;
}
