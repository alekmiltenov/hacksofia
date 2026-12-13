import { randomUUID } from 'node:crypto';
import { betterAuth } from 'better-auth';
import { testUtils } from 'better-auth/plugins';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { app } from '../../app.js';
import type { User } from '../../generated/prisma/client.js';
import { auth, authOrigin } from '../../lib/auth.js';
import { db } from '../../lib/db.js';

const testAuth = betterAuth({ ...auth.options, plugins: [testUtils()] });
const userId = randomUUID();
const path = '/api/admin/sponsors';

const endpoints = [
  ['get', false, undefined],
  ['post', false, { name: 'Beta', tier: 'beta' }],
  ['patch', true, { name: 'Updated' }],
  ['delete', true, undefined],
] as const;

beforeEach(async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockRejectedValue(new Error('Unexpected provider request')),
  );
  await clearData();
});

afterEach(async () => {
  vi.unstubAllGlobals();
  await clearData();
});

describe('admin sponsors auth and origin', () => {
  it('rejects visitors on all endpoints', async () => {
    const sponsor = await db.sponsor.create({
      data: { name: 'Acme', tier: 'alpha' },
    });

    for (const [method, hasId, body] of endpoints) {
      const req = request(app)[method](hasId ? `${path}/${sponsor.id}` : path);
      if (method === 'get') req.expect('Cache-Control', 'no-store');
      else req.set('Origin', authOrigin);
      if (body) req.send(body);
      await req.expect(401).expect(hasError('not_logged_in'));
    }
  });

  it('rejects participants on all endpoints', async () => {
    const cookie = await signIn({ role: 'participant' });
    const sponsor = await db.sponsor.create({
      data: { name: 'Acme', tier: 'alpha' },
    });

    for (const [method, hasId, body] of endpoints) {
      const req = request(app)
        [method](hasId ? `${path}/${sponsor.id}` : path)
        .set('Cookie', cookie);
      if (method !== 'get') req.set('Origin', authOrigin);
      if (body) req.send(body);
      await req.expect(403).expect(hasError('forbidden'));
    }
  });

  it('rejects missing or mismatched Origin on writes', async () => {
    const cookie = await signIn();
    const sponsor = await db.sponsor.create({
      data: { name: 'Acme', tier: 'alpha' },
    });

    for (const badOrigin of [undefined, 'https://evil.example']) {
      for (const [method, hasId, body] of endpoints.slice(1)) {
        const req = request(app)
          [method](hasId ? `${path}/${sponsor.id}` : path)
          .set('Cookie', cookie);
        if (badOrigin) req.set('Origin', badOrigin);
        if (body) req.send(body);
        await req.expect(403).expect(hasError('forbidden'));
      }
    }

    expect(await db.adminLog.count()).toBe(0);
  });
});

describe('admin sponsors input validation', () => {
  it('rejects query parameters and request bodies on GET', async () => {
    const cookie = await signIn();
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

  it('rejects request bodies on DELETE', async () => {
    const cookie = await signIn();
    const sponsor = await db.sponsor.create({
      data: { name: 'Keep Me', tier: 'alpha' },
    });

    await request(app)
      .delete(`${path}/${sponsor.id}`)
      .set('Cookie', cookie)
      .set('Origin', authOrigin)
      .send({ force: true })
      .expect(400)
      .expect(hasError('validation_failed'));

    expect(
      await db.sponsor.findUnique({ where: { id: sponsor.id } }),
    ).not.toBeNull();
  });

  it.each([
    ['missing name', { tier: 'alpha' }],
    ['blank name', { name: '   ', tier: 'alpha' }],
    ['too-long name', { name: 'a'.repeat(101), tier: 'alpha' }],
    ['NUL in name', { name: 'Ac\u0000me', tier: 'alpha' }],
    ['lone surrogate in name', { name: 'Ac\ud800me', tier: 'alpha' }],
    ['missing tier', { name: 'Acme' }],
    ['invalid tier', { name: 'Acme', tier: 'platinum' }],
    [
      'http logoUrl',
      { name: 'Acme', tier: 'alpha', logoUrl: 'http://example.com/a.png' },
    ],
    [
      'malformed websiteUrl',
      { name: 'Acme', tier: 'alpha', websiteUrl: 'https://' },
    ],
    [
      'newline in logoUrl',
      { name: 'Acme', tier: 'alpha', logoUrl: 'https://example.com/a\nb.png' },
    ],
    [
      'space in websiteUrl',
      { name: 'Acme', tier: 'alpha', websiteUrl: 'https://example.com/a b' },
    ],
    [
      'non-boolean isVisible',
      { name: 'Acme', tier: 'alpha', isVisible: 'true' },
    ],
    ['unknown field', { name: 'Acme', tier: 'alpha', extra: 1 }],
  ])('POST rejects %s with 400 validation_failed', async (_label, body) => {
    const cookie = await signIn();
    await request(app)
      .post(path)
      .set('Cookie', cookie)
      .set('Origin', authOrigin)
      .send(body)
      .expect(400)
      .expect(hasError('validation_failed'));

    expect(await db.sponsor.count()).toBe(0);
    expect(await db.adminLog.count()).toBe(0);
  });

  it.each([
    ['empty body', {}],
    ['null name', { name: null }],
    ['invalid tier', { tier: 'gold' }],
    ['http websiteUrl', { websiteUrl: 'http://example.com' }],
    ['unknown field', { unknown: true }],
  ])('PATCH rejects %s with 400 validation_failed', async (_label, body) => {
    const cookie = await signIn();
    const sponsor = await db.sponsor.create({
      data: { name: 'Initial', tier: 'alpha' },
    });

    await request(app)
      .patch(`${path}/${sponsor.id}`)
      .set('Cookie', cookie)
      .set('Origin', authOrigin)
      .send(body)
      .expect(400)
      .expect(hasError('validation_failed'));

    expect(await db.adminLog.count()).toBe(0);
  });
});

async function signIn(overrides: Partial<User> = {}) {
  await db.user.create({
    data: {
      id: userId,
      name: 'Admin User',
      email: `${userId}@example.com`,
      emailVerified: true,
      role: 'admin',
      ...overrides,
    },
  });
  const { test } = await testAuth.$context;
  const { cookies } = await test.login({ userId });
  const [cookie] = cookies;
  return `${cookie.name}=${cookie.value}`;
}

async function clearData() {
  await db.$transaction([
    db.adminLog.deleteMany({ where: { targetType: 'sponsor' } }),
    db.sponsor.deleteMany(),
    db.user.deleteMany({ where: { id: userId } }),
  ]);
}

function hasError(error: string) {
  return ({ body }: { body: unknown }) => expect(body).toMatchObject({ error });
}
