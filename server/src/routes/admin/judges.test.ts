import { randomUUID } from 'node:crypto';
import { betterAuth } from 'better-auth';
import { testUtils } from 'better-auth/plugins';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { app } from '../../app.js';
import type { Judge, User } from '../../generated/prisma/client.js';
import { auth, authOrigin } from '../../lib/auth.js';
import { db } from '../../lib/db.js';

const testAuth = betterAuth({ ...auth.options, plugins: [testUtils()] });
const userId = randomUUID();
const path = '/api/admin/judges';

beforeEach(clearData);
afterEach(clearData);

describe('GET /api/admin/judges', () => {
  it('rejects a visitor', async () => {
    await request(app)
      .get(path)
      .expect('Cache-Control', 'no-store')
      .expect(401)
      .expect(hasError('not_logged_in'));
  });

  it('rejects a participant', async () => {
    const cookie = await signIn('participant');
    await request(app)
      .get(path)
      .set('Cookie', cookie)
      .expect(403)
      .expect(hasError('forbidden'));
  });

  it('returns all judges including hidden ones ordered by name while hiding them from public GET /api/judges', async () => {
    const cookie = await signIn('admin');
    const zed = await db.judge.create({
      data: { name: 'Zed', isVisible: false },
    });
    const ada = await db.judge.create({
      data: {
        name: 'Ada',
        company: 'Example Ltd',
        bioBg: 'Биография',
        bioEn: 'Bio',
        photoUrl: 'https://example.com/ada.png',
        isVisible: true,
      },
    });

    await request(app)
      .get(path)
      .set('Cookie', cookie)
      .expect('Cache-Control', 'no-store')
      .expect(200, {
        judges: [
          {
            id: ada.id,
            name: 'Ada',
            company: 'Example Ltd',
            bioBg: 'Биография',
            bioEn: 'Bio',
            photoUrl: 'https://example.com/ada.png',
            isVisible: true,
          },
          {
            id: zed.id,
            name: 'Zed',
            company: null,
            bioBg: null,
            bioEn: null,
            photoUrl: null,
            isVisible: false,
          },
        ],
      });

    await request(app)
      .get('/api/judges')
      .expect(200, {
        judges: [
          {
            id: ada.id,
            name: 'Ada',
            company: 'Example Ltd',
            bioBg: 'Биография',
            bioEn: 'Bio',
            photoUrl: 'https://example.com/ada.png',
            isVisible: true,
          },
        ],
      });
  });

  it('rejects query parameters and request bodies', async () => {
    const cookie = await signIn('admin');
    await request(app)
      .get(`${path}?visible=true`)
      .set('Cookie', cookie)
      .expect(400)
      .expect(hasError('validation_failed'));

    await request(app)
      .get(path)
      .set('Cookie', cookie)
      .send({})
      .expect(400)
      .expect(hasError('validation_failed'));
  });
});

describe('POST /api/admin/judges', () => {
  it('rejects a visitor and a participant', async () => {
    await request(app)
      .post(path)
      .set('Origin', authOrigin)
      .send({ name: 'Ada' })
      .expect(401)
      .expect(hasError('not_logged_in'));

    const cookie = await signIn('participant');
    await request(app)
      .post(path)
      .set('Cookie', cookie)
      .set('Origin', authOrigin)
      .send({ name: 'Ada' })
      .expect(403)
      .expect(hasError('forbidden'));
  });

  it('creates a judge with defaults and writes an admin log entry', async () => {
    const cookie = await signIn('admin');
    const res = await request(app)
      .post(path)
      .set('Cookie', cookie)
      .set('Origin', authOrigin)
      .send({ name: '  Ada Lovelace  ' })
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

    const logs = await db.adminLog.findMany({ where: { adminId: userId } });
    expect(logs).toHaveLength(1);
    expect(logs[0]).toMatchObject({
      adminId: userId,
      action: 'judge.create',
      targetType: 'judge',
      targetId: judge.id,
      before: null,
      after: judge,
    });
  });

  it('creates a hidden judge with all fields and omits it from public GET /api/judges', async () => {
    const cookie = await signIn('admin');
    const res = await request(app)
      .post(path)
      .set('Cookie', cookie)
      .set('Origin', authOrigin)
      .send({
        name: 'Grace Hopper',
        company: 'US Navy',
        bioBg: 'Пионер',
        bioEn: 'Pioneer',
        photoUrl: 'https://example.com/grace.jpg',
        isVisible: false,
      })
      .expect(201);

    const { judge } = res.body as { judge: Judge };
    expect(judge).toMatchObject({
      name: 'Grace Hopper',
      company: 'US Navy',
      bioBg: 'Пионер',
      bioEn: 'Pioneer',
      photoUrl: 'https://example.com/grace.jpg',
      isVisible: false,
    });

    await request(app).get('/api/judges').expect(200, { judges: [] });
  });

  it('rejects invalid payloads and query parameters', async () => {
    const cookie = await signIn('admin');

    await request(app)
      .post(`${path}?extra=1`)
      .set('Cookie', cookie)
      .set('Origin', authOrigin)
      .send({ name: 'Ada' })
      .expect(400)
      .expect(hasError('validation_failed'));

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
      { name: 'Ada', unknownField: true },
    ];

    for (const body of invalidBodies) {
      await request(app)
        .post(path)
        .set('Cookie', cookie)
        .set('Origin', authOrigin)
        .send(body)
        .expect(400)
        .expect(hasError('validation_failed'));
    }

    expect(await db.judge.count()).toBe(0);
    expect(await db.adminLog.count({ where: { adminId: userId } })).toBe(0);
  });
});

describe('PATCH /api/admin/judges/:id', () => {
  it('rejects a visitor and a participant', async () => {
    const judge = await db.judge.create({ data: { name: 'Ada' } });

    await request(app)
      .patch(`${path}/${judge.id}`)
      .set('Origin', authOrigin)
      .send({ name: 'Grace' })
      .expect(401)
      .expect(hasError('not_logged_in'));

    const cookie = await signIn('participant');
    await request(app)
      .patch(`${path}/${judge.id}`)
      .set('Cookie', cookie)
      .set('Origin', authOrigin)
      .send({ name: 'Grace' })
      .expect(403)
      .expect(hasError('forbidden'));
  });

  it('updates fields, clears nullable fields, and logs before/after snapshots', async () => {
    const cookie = await signIn('admin');
    const created = await db.judge.create({
      data: {
        name: 'Ada',
        company: 'Example Ltd',
        bioBg: 'Стара биография',
        bioEn: 'Old bio',
        photoUrl: 'https://example.com/old.png',
        isVisible: true,
      },
    });

    const res = await request(app)
      .patch(`${path}/${created.id}`)
      .set('Cookie', cookie)
      .set('Origin', authOrigin)
      .send({
        name: 'Ada Lovelace',
        company: null,
        bioEn: null,
        isVisible: false,
      })
      .expect('Cache-Control', 'no-store')
      .expect(200);

    const { judge } = res.body as { judge: Judge };
    expect(judge).toEqual({
      id: created.id,
      name: 'Ada Lovelace',
      company: null,
      bioBg: 'Стара биография',
      bioEn: null,
      photoUrl: 'https://example.com/old.png',
      isVisible: false,
    });

    const logs = await db.adminLog.findMany({ where: { adminId: userId } });
    expect(logs).toHaveLength(1);
    expect(logs[0]).toMatchObject({
      adminId: userId,
      action: 'judge.update',
      targetType: 'judge',
      targetId: created.id,
      before: created,
      after: judge,
    });
  });

  it('returns 404 for an unknown judge id', async () => {
    const cookie = await signIn('admin');
    await request(app)
      .patch(`${path}/${randomUUID()}`)
      .set('Cookie', cookie)
      .set('Origin', authOrigin)
      .send({ name: 'Ada' })
      .expect(404)
      .expect(hasError('not_found'));
  });

  it('rejects empty body, invalid id, and invalid fields', async () => {
    const cookie = await signIn('admin');
    const judge = await db.judge.create({ data: { name: 'Ada' } });

    await request(app)
      .patch(`${path}/bad.id`)
      .set('Cookie', cookie)
      .set('Origin', authOrigin)
      .send({ name: 'Grace' })
      .expect(400)
      .expect(hasError('validation_failed'));

    await request(app)
      .patch(`${path}/${judge.id}`)
      .set('Cookie', cookie)
      .set('Origin', authOrigin)
      .send({})
      .expect(400)
      .expect(hasError('validation_failed'));

    await request(app)
      .patch(`${path}/${judge.id}`)
      .set('Cookie', cookie)
      .set('Origin', authOrigin)
      .send({ name: null })
      .expect(400)
      .expect(hasError('validation_failed'));
  });
});

describe('DELETE /api/admin/judges/:id', () => {
  it('rejects a visitor and a participant', async () => {
    const judge = await db.judge.create({ data: { name: 'Ada' } });

    await request(app)
      .delete(`${path}/${judge.id}`)
      .set('Origin', authOrigin)
      .expect(401)
      .expect(hasError('not_logged_in'));

    const cookie = await signIn('participant');
    await request(app)
      .delete(`${path}/${judge.id}`)
      .set('Cookie', cookie)
      .set('Origin', authOrigin)
      .expect(403)
      .expect(hasError('forbidden'));
  });

  it('deletes a judge and writes an admin log entry', async () => {
    const cookie = await signIn('admin');
    const judge = await db.judge.create({
      data: { name: 'Ada', company: 'Example Ltd' },
    });

    await request(app)
      .delete(`${path}/${judge.id}`)
      .set('Cookie', cookie)
      .set('Origin', authOrigin)
      .expect('Cache-Control', 'no-store')
      .expect(204);

    expect(await db.judge.findUnique({ where: { id: judge.id } })).toBeNull();

    const logs = await db.adminLog.findMany({ where: { adminId: userId } });
    expect(logs).toHaveLength(1);
    expect(logs[0]).toMatchObject({
      adminId: userId,
      action: 'judge.delete',
      targetType: 'judge',
      targetId: judge.id,
      before: judge,
      after: null,
    });
  });

  it('returns 404 for an unknown judge id', async () => {
    const cookie = await signIn('admin');
    await request(app)
      .delete(`${path}/${randomUUID()}`)
      .set('Cookie', cookie)
      .set('Origin', authOrigin)
      .expect(404)
      .expect(hasError('not_found'));
  });

  it('rejects invalid id, query parameters, and request bodies', async () => {
    const cookie = await signIn('admin');
    const judge = await db.judge.create({ data: { name: 'Ada' } });

    await request(app)
      .delete(`${path}/bad.id`)
      .set('Cookie', cookie)
      .set('Origin', authOrigin)
      .expect(400)
      .expect(hasError('validation_failed'));

    await request(app)
      .delete(`${path}/${judge.id}?force=true`)
      .set('Cookie', cookie)
      .set('Origin', authOrigin)
      .expect(400)
      .expect(hasError('validation_failed'));

    await request(app)
      .delete(`${path}/${judge.id}`)
      .set('Cookie', cookie)
      .set('Origin', authOrigin)
      .send({})
      .expect(400)
      .expect(hasError('validation_failed'));
  });
});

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

function hasError(code: string) {
  return ({ body }: request.Response) => {
    expect(body).toMatchObject({ error: code });
  };
}
