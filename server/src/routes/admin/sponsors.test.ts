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
      .expect(200, { sponsors: [alphaA, alphaZ, beta, partner] });

    const publicResponse = await request(app).get('/api/sponsors').expect(200);
    expect(publicResponse.body).toEqual({
      sponsors: [
        { ...alphaZ, isVisible: undefined },
        { ...beta, isVisible: undefined },
      ],
    });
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
    expect(sponsor).toMatchObject({
      name: 'Acme Corp',
      tier: 'alpha',
      logoUrl: null,
      websiteUrl: null,
      isVisible: true,
    });
    expect(typeof sponsor.id).toBe('string');

    expect(await db.adminLog.findMany()).toMatchObject([
      {
        adminId: userId,
        action: 'sponsor.create',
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

    const updated = { ...initial, name: 'Renamed', logoUrl: null };
    expect(response.body).toEqual({ sponsor: updated });

    expect(await db.adminLog.findMany()).toMatchObject([
      {
        adminId: userId,
        action: 'sponsor.update',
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
      .expect(({ body }) => expect(body).toMatchObject({ error: 'not_found' }));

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
        action: 'sponsor.delete',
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
      .expect(({ body }) => expect(body).toMatchObject({ error: 'not_found' }));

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
