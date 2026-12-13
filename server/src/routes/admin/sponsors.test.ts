import { randomUUID } from 'node:crypto';
import { betterAuth } from 'better-auth';
import { testUtils } from 'better-auth/plugins';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { app } from '../../app.js';
import type { Sponsor, User } from '../../generated/prisma/client.js';
import { auth, authOrigin } from '../../lib/auth.js';
import { db } from '../../lib/db.js';

const testAuth = betterAuth({ ...auth.options, plugins: [testUtils()] });
const userId = randomUUID();
const path = '/api/admin/sponsors';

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

    await request(app)
      .get(path)
      .expect('Cache-Control', 'no-store')
      .expect(401)
      .expect(hasError('not_logged_in'));

    await request(app)
      .post(path)
      .set('Origin', authOrigin)
      .send({ name: 'Beta', tier: 'beta' })
      .expect(401)
      .expect(hasError('not_logged_in'));

    await request(app)
      .patch(`${path}/${sponsor.id}`)
      .set('Origin', authOrigin)
      .send({ name: 'Updated' })
      .expect(401)
      .expect(hasError('not_logged_in'));

    await request(app)
      .delete(`${path}/${sponsor.id}`)
      .set('Origin', authOrigin)
      .expect(401)
      .expect(hasError('not_logged_in'));
  });

  it('rejects participants on all endpoints', async () => {
    const cookie = await signIn({ role: 'participant' });
    const sponsor = await db.sponsor.create({
      data: { name: 'Acme', tier: 'alpha' },
    });

    await request(app)
      .get(path)
      .set('Cookie', cookie)
      .expect(403)
      .expect(hasError('forbidden'));

    await request(app)
      .post(path)
      .set('Cookie', cookie)
      .set('Origin', authOrigin)
      .send({ name: 'Beta', tier: 'beta' })
      .expect(403)
      .expect(hasError('forbidden'));

    await request(app)
      .patch(`${path}/${sponsor.id}`)
      .set('Cookie', cookie)
      .set('Origin', authOrigin)
      .send({ name: 'Updated' })
      .expect(403)
      .expect(hasError('forbidden'));

    await request(app)
      .delete(`${path}/${sponsor.id}`)
      .set('Cookie', cookie)
      .set('Origin', authOrigin)
      .expect(403)
      .expect(hasError('forbidden'));
  });

  it('rejects missing or mismatched Origin on writes', async () => {
    const cookie = await signIn();
    const sponsor = await db.sponsor.create({
      data: { name: 'Acme', tier: 'alpha' },
    });

    for (const badOrigin of [undefined, 'https://evil.example']) {
      const post = request(app).post(path).set('Cookie', cookie);
      if (badOrigin) post.set('Origin', badOrigin);
      await post
        .send({ name: 'Beta', tier: 'beta' })
        .expect(403)
        .expect(hasError('forbidden'));

      const patch = request(app)
        .patch(`${path}/${sponsor.id}`)
        .set('Cookie', cookie);
      if (badOrigin) patch.set('Origin', badOrigin);
      await patch
        .send({ name: 'Updated' })
        .expect(403)
        .expect(hasError('forbidden'));

      const del = request(app)
        .delete(`${path}/${sponsor.id}`)
        .set('Cookie', cookie);
      if (badOrigin) del.set('Origin', badOrigin);
      await del.expect(403).expect(hasError('forbidden'));
    }

    expect(await db.adminLog.count()).toBe(0);
  });
});

describe('GET /api/admin/sponsors', () => {
  it('returns all sponsors including hidden ones, ordered by tier then name', async () => {
    const cookie = await signIn();
    const partner = await db.sponsor.create({
      data: { name: 'Partner', tier: 'partner', isVisible: false },
    });
    const alphaZ = await db.sponsor.create({
      data: { name: 'Zed', tier: 'alpha', isVisible: true },
    });
    const alphaA = await db.sponsor.create({
      data: { name: 'Alpha', tier: 'alpha', isVisible: false },
    });
    const beta = await db.sponsor.create({
      data: {
        name: 'Beta',
        tier: 'beta',
        logoUrl: 'https://example.com/logo.png',
        websiteUrl: 'https://example.com',
      },
    });

    await request(app)
      .get(path)
      .set('Cookie', cookie)
      .expect('Cache-Control', 'no-store')
      .expect(200, {
        sponsors: [alphaA, alphaZ, beta, partner],
      });

    const publicResponse = await request(app).get('/api/sponsors').expect(200);
    expect(publicResponse.body).toEqual({
      sponsors: [alphaZ, beta],
    });
  });

  it('rejects query parameters and request bodies', async () => {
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
});

describe('POST /api/admin/sponsors', () => {
  it('creates a sponsor with defaults and logs the creation', async () => {
    const cookie = await signIn();
    const response = await request(app)
      .post(path)
      .set('Cookie', cookie)
      .set('Origin', authOrigin)
      .send({ name: '  Acme Corp  ', tier: 'alpha' })
      .expect('Cache-Control', 'no-store')
      .expect(201);

    const { sponsor } = response.body as { sponsor: Sponsor };
    const expected = {
      name: 'Acme Corp',
      tier: 'alpha',
      logoUrl: null,
      websiteUrl: null,
      isVisible: true,
    };
    expect(sponsor).toMatchObject(expected);
    expect(typeof sponsor.id).toBe('string');

    expect(await db.adminLog.findMany()).toMatchObject([
      {
        adminId: userId,
        action: 'create',
        targetType: 'sponsor',
        targetId: sponsor.id,
        before: null,
        after: sponsor,
      },
    ]);
  });

  it('creates a hidden sponsor absent from public GET /api/sponsors', async () => {
    const cookie = await signIn();
    const response = await request(app)
      .post(path)
      .set('Cookie', cookie)
      .set('Origin', authOrigin)
      .send({
        name: 'Stealth',
        tier: 'gamma',
        logoUrl: 'https://example.com/stealth.svg',
        websiteUrl: 'https://example.com',
        isVisible: false,
      })
      .expect(201);

    expect(response.body).toMatchObject({
      sponsor: {
        name: 'Stealth',
        tier: 'gamma',
        logoUrl: 'https://example.com/stealth.svg',
        websiteUrl: 'https://example.com',
        isVisible: false,
      },
    });

    await request(app).get('/api/sponsors').expect(200, { sponsors: [] });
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
      'non-boolean isVisible',
      { name: 'Acme', tier: 'alpha', isVisible: 'true' },
    ],
    ['unknown field', { name: 'Acme', tier: 'alpha', extra: 1 }],
  ])('rejects %s with 400 validation_failed', async (_label, body) => {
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
});

describe('PATCH /api/admin/sponsors/:id', () => {
  it('updates partial fields, clears nullable URLs, and logs before/after', async () => {
    const cookie = await signIn();
    const initial = await db.sponsor.create({
      data: {
        name: 'Initial',
        tier: 'beta',
        logoUrl: 'https://example.com/old.png',
        websiteUrl: 'https://example.com',
        isVisible: false,
      },
    });

    const response = await request(app)
      .patch(`${path}/${initial.id}`)
      .set('Cookie', cookie)
      .set('Origin', authOrigin)
      .send({ name: 'Renamed', logoUrl: null })
      .expect('Cache-Control', 'no-store')
      .expect(200);

    const updated = {
      id: initial.id,
      name: 'Renamed',
      tier: 'beta',
      logoUrl: null,
      websiteUrl: 'https://example.com',
      isVisible: false,
    };
    expect(response.body).toEqual({ sponsor: updated });

    expect(await db.adminLog.findMany()).toMatchObject([
      {
        adminId: userId,
        action: 'update',
        targetType: 'sponsor',
        targetId: initial.id,
        before: initial,
        after: updated,
      },
    ]);
  });

  it('returns 404 for an unknown id', async () => {
    const cookie = await signIn();
    await request(app)
      .patch(`${path}/${randomUUID()}`)
      .set('Cookie', cookie)
      .set('Origin', authOrigin)
      .send({ name: 'Renamed' })
      .expect(404)
      .expect(hasError('not_found'));

    expect(await db.adminLog.count()).toBe(0);
  });

  it('rejects empty body, invalid fields, and unknown fields', async () => {
    const cookie = await signIn();
    const sponsor = await db.sponsor.create({
      data: { name: 'Initial', tier: 'alpha' },
    });

    for (const badBody of [
      {},
      { name: null },
      { tier: 'gold' },
      { websiteUrl: 'http://example.com' },
      { unknown: true },
    ]) {
      await request(app)
        .patch(`${path}/${sponsor.id}`)
        .set('Cookie', cookie)
        .set('Origin', authOrigin)
        .send(badBody)
        .expect(400)
        .expect(hasError('validation_failed'));
    }

    expect(await db.adminLog.count()).toBe(0);
  });
});

describe('DELETE /api/admin/sponsors/:id', () => {
  it('deletes the sponsor and logs before and null after', async () => {
    const cookie = await signIn();
    const sponsor = await db.sponsor.create({
      data: { name: 'To Delete', tier: 'partner' },
    });

    await request(app)
      .delete(`${path}/${sponsor.id}`)
      .set('Cookie', cookie)
      .set('Origin', authOrigin)
      .expect('Cache-Control', 'no-store')
      .expect(204);

    expect(
      await db.sponsor.findUnique({ where: { id: sponsor.id } }),
    ).toBeNull();
    expect(await db.adminLog.findMany()).toMatchObject([
      {
        adminId: userId,
        action: 'delete',
        targetType: 'sponsor',
        targetId: sponsor.id,
        before: sponsor,
        after: null,
      },
    ]);
  });

  it('returns 404 for an unknown id', async () => {
    const cookie = await signIn();
    await request(app)
      .delete(`${path}/${randomUUID()}`)
      .set('Cookie', cookie)
      .set('Origin', authOrigin)
      .expect(404)
      .expect(hasError('not_found'));

    expect(await db.adminLog.count()).toBe(0);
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
