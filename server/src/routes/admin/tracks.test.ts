import { randomUUID } from 'node:crypto';
import { betterAuth } from 'better-auth';
import { testUtils } from 'better-auth/plugins';
import request from 'supertest';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { app } from '../../app.js';
import type { Role } from '../../generated/prisma/client.js';
import { auth, authOrigin } from '../../lib/auth.js';
import { db } from '../../lib/db.js';

const testAuth = betterAuth({ ...auth.options, plugins: [testUtils()] });
const adminId = randomUUID();
const participantId = randomUUID();
const leaderId = randomUUID();
const path = '/api/admin/tracks';

type TrackResponse = {
  track: { id: string; nameBg: string; nameEn: string | null };
};

beforeEach(cleanUp);
afterEach(cleanUp);

async function cleanUp() {
  await db.$transaction([
    db.adminLog.deleteMany({
      where: { adminId: { in: [adminId, participantId] } },
    }),
    db.team.deleteMany({ where: { leaderId } }),
    db.track.deleteMany(),
    db.user.deleteMany({
      where: { id: { in: [adminId, participantId, leaderId] } },
    }),
  ]);
}

it('rejects visitors on all endpoints', async () => {
  const id = randomUUID();
  await request(app)
    .get(path)
    .expect('Cache-Control', 'no-store')
    .expect(401)
    .expect(hasError('not_logged_in'));
  await request(app)
    .post(path)
    .set('Origin', authOrigin)
    .send({ nameBg: 'AI' })
    .expect(401)
    .expect(hasError('not_logged_in'));
  await request(app)
    .patch(`${path}/${id}`)
    .set('Origin', authOrigin)
    .send({ nameBg: 'AI' })
    .expect(401)
    .expect(hasError('not_logged_in'));
  await request(app)
    .delete(`${path}/${id}`)
    .set('Origin', authOrigin)
    .expect(401)
    .expect(hasError('not_logged_in'));
});

it('rejects participants on all endpoints', async () => {
  const cookie = await signIn(participantId, 'participant');
  const id = randomUUID();
  await request(app)
    .get(path)
    .set('Cookie', cookie)
    .expect(403)
    .expect(hasError('forbidden'));
  await request(app)
    .post(path)
    .set('Cookie', cookie)
    .set('Origin', authOrigin)
    .send({ nameBg: 'AI' })
    .expect(403)
    .expect(hasError('forbidden'));
  await request(app)
    .patch(`${path}/${id}`)
    .set('Cookie', cookie)
    .set('Origin', authOrigin)
    .send({ nameBg: 'AI' })
    .expect(403)
    .expect(hasError('forbidden'));
  await request(app)
    .delete(`${path}/${id}`)
    .set('Cookie', cookie)
    .set('Origin', authOrigin)
    .expect(403)
    .expect(hasError('forbidden'));
});

it('rejects write requests without a matching Origin', async () => {
  const cookie = await signIn(adminId, 'admin');
  const id = randomUUID();
  for (const origin of [undefined, 'https://other.example']) {
    const post = request(app)
      .post(path)
      .set('Cookie', cookie)
      .send({ nameBg: 'AI' });
    const patch = request(app)
      .patch(`${path}/${id}`)
      .set('Cookie', cookie)
      .send({ nameBg: 'AI' });
    const del = request(app).delete(`${path}/${id}`).set('Cookie', cookie);
    if (origin) {
      post.set('Origin', origin);
      patch.set('Origin', origin);
      del.set('Origin', origin);
    }
    await post.expect(403).expect(hasError('forbidden'));
    await patch.expect(403).expect(hasError('forbidden'));
    await del.expect(403).expect(hasError('forbidden'));
  }
});

it('lists tracks ordered by Bulgarian name and id', async () => {
  const cookie = await signIn(adminId, 'admin');
  await request(app)
    .get(path)
    .set('Cookie', cookie)
    .expect('Cache-Control', 'no-store')
    .expect(200, { tracks: [] });

  const software = await db.track.create({
    data: { nameBg: 'Софтуер', nameEn: 'Software' },
  });
  const ai = await db.track.create({
    data: { nameBg: 'Изкуствен интелект' },
  });
  const hardware = await db.track.create({
    data: { nameBg: 'Хардуер', nameEn: 'Hardware' },
  });

  await request(app)
    .get(path)
    .set('Cookie', cookie)
    .expect(200, {
      tracks: [
        { id: ai.id, nameBg: 'Изкуствен интелект', nameEn: null },
        { id: software.id, nameBg: 'Софтуер', nameEn: 'Software' },
        { id: hardware.id, nameBg: 'Хардуер', nameEn: 'Hardware' },
      ],
    });
});

it('creates a track, logs it, and exposes it on GET /api/tracks', async () => {
  const cookie = await signIn(adminId, 'admin');
  const created = await request(app)
    .post(path)
    .set('Cookie', cookie)
    .set('Origin', authOrigin)
    .send({ nameBg: '  Уеб  ', nameEn: '  Web  ' })
    .expect('Cache-Control', 'no-store')
    .expect(201);

  const firstBody = created.body as TrackResponse;
  expect(firstBody.track.id.length).toBeGreaterThan(0);
  expect(firstBody).toEqual({
    track: { id: firstBody.track.id, nameBg: 'Уеб', nameEn: 'Web' },
  });

  const withoutEn = await request(app)
    .post(path)
    .set('Cookie', cookie)
    .set('Origin', authOrigin)
    .send({ nameBg: '🤖'.repeat(60) })
    .expect(201);

  const secondBody = withoutEn.body as TrackResponse;
  expect(secondBody.track.id.length).toBeGreaterThan(0);
  expect(secondBody).toEqual({
    track: {
      id: secondBody.track.id,
      nameBg: '🤖'.repeat(60),
      nameEn: null,
    },
  });

  await request(app)
    .get('/api/tracks')
    .expect(200, {
      tracks: [secondBody.track, firstBody.track],
    });

  const logs = await db.adminLog.findMany({
    where: { adminId },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
  });
  expect(logs).toMatchObject([
    {
      adminId,
      action: 'create',
      targetType: 'track',
      targetId: firstBody.track.id,
      before: null,
      after: firstBody.track,
    },
    {
      adminId,
      action: 'create',
      targetType: 'track',
      targetId: secondBody.track.id,
      before: null,
      after: secondBody.track,
    },
  ]);
});

it('updates a track, logs before/after, and reflects on GET /api/tracks', async () => {
  const cookie = await signIn(adminId, 'admin');
  const original = await db.track.create({
    data: { nameBg: 'Игри', nameEn: 'Games' },
  });

  const updated = await request(app)
    .patch(`${path}/${original.id}`)
    .set('Cookie', cookie)
    .set('Origin', authOrigin)
    .send({ nameBg: '  Гейминг  ', nameEn: null })
    .expect('Cache-Control', 'no-store')
    .expect(200);

  const updatedBody = updated.body as TrackResponse;
  expect(updatedBody).toEqual({
    track: { id: original.id, nameBg: 'Гейминг', nameEn: null },
  });

  await request(app)
    .get('/api/tracks')
    .expect(200, { tracks: [updatedBody.track] });

  const logs = await db.adminLog.findMany({ where: { adminId } });
  expect(logs).toMatchObject([
    {
      adminId,
      action: 'update',
      targetType: 'track',
      targetId: original.id,
      before: { id: original.id, nameBg: 'Игри', nameEn: 'Games' },
      after: { id: original.id, nameBg: 'Гейминг', nameEn: null },
    },
  ]);
});

it('deletes a track, clears team.trackId, logs it, and reflects on GET /api/tracks', async () => {
  const cookie = await signIn(adminId, 'admin');
  const track = await db.track.create({
    data: { nameBg: 'Сигурност', nameEn: 'Security' },
  });
  const team = await db.$transaction(async (tx) => {
    await tx.user.create({
      data: {
        id: leaderId,
        email: `leader-${leaderId}@example.com`,
        emailVerified: true,
        name: 'Leader',
      },
    });
    const created = await tx.team.create({
      data: {
        name: `Team-${leaderId.slice(0, 8)}`,
        leaderId,
        trackId: track.id,
        inviteToken: randomUUID(),
      },
    });
    await tx.user.update({
      where: { id: leaderId },
      data: { teamId: created.id },
    });
    return created;
  });

  await request(app)
    .delete(`${path}/${track.id}`)
    .set('Cookie', cookie)
    .set('Origin', authOrigin)
    .expect('Cache-Control', 'no-store')
    .expect(204, '');

  const updatedTeam = await db.team.findUnique({ where: { id: team.id } });
  expect(updatedTeam?.trackId).toBeNull();
  await request(app).get('/api/tracks').expect(200, { tracks: [] });

  const logs = await db.adminLog.findMany({ where: { adminId } });
  expect(logs).toMatchObject([
    {
      adminId,
      action: 'delete',
      targetType: 'track',
      targetId: track.id,
      before: { id: track.id, nameBg: 'Сигурност', nameEn: 'Security' },
      after: null,
    },
  ]);
});

it('returns 404 for unknown track ids', async () => {
  const cookie = await signIn(adminId, 'admin');
  const unknownId = randomUUID();
  await request(app)
    .patch(`${path}/${unknownId}`)
    .set('Cookie', cookie)
    .set('Origin', authOrigin)
    .send({ nameBg: 'AI' })
    .expect(404)
    .expect(hasError('not_found'));
  await request(app)
    .delete(`${path}/${unknownId}`)
    .set('Cookie', cookie)
    .set('Origin', authOrigin)
    .expect(404)
    .expect(hasError('not_found'));
});

it('validates bodies, query parameters, and empty requests', async () => {
  const cookie = await signIn(adminId, 'admin');
  const track = await db.track.create({ data: { nameBg: 'AI' } });

  await request(app)
    .get(`${path}?extra=1`)
    .set('Cookie', cookie)
    .expect(400)
    .expect(hasError('validation_failed'));
  await request(app)
    .get(path)
    .set('Cookie', cookie)
    .send({ extra: 1 })
    .expect(400)
    .expect(hasError('validation_failed'));
  await request(app)
    .delete(`${path}/${track.id}`)
    .set('Cookie', cookie)
    .set('Origin', authOrigin)
    .send({ extra: 1 })
    .expect(400)
    .expect(hasError('validation_failed'));

  for (const invalidBody of [
    {},
    { nameBg: '   ' },
    { nameBg: 'А'.repeat(61) },
    { nameBg: 'AI', nameEn: 'A'.repeat(61) },
    { nameBg: 'AI\0' },
    { nameBg: 'AI', extra: true },
  ]) {
    await request(app)
      .post(path)
      .set('Cookie', cookie)
      .set('Origin', authOrigin)
      .send(invalidBody)
      .expect(400)
      .expect(hasError('validation_failed'));
  }

  for (const invalidPatch of [
    {},
    { nameBg: null },
    { nameBg: '   ' },
    { nameBg: 'А'.repeat(61) },
    { nameEn: 'A'.repeat(61) },
    { extra: true },
  ]) {
    await request(app)
      .patch(`${path}/${track.id}`)
      .set('Cookie', cookie)
      .set('Origin', authOrigin)
      .send(invalidPatch)
      .expect(400)
      .expect(hasError('validation_failed'));
  }
});

async function signIn(id: string, role: Role) {
  await db.user.create({
    data: {
      id,
      email: `${role}-${id}@example.com`,
      emailVerified: true,
      name: role,
      role,
    },
  });
  const { test } = await testAuth.$context;
  const { cookies } = await test.login({ userId: id });
  const [cookie] = cookies;
  return `${cookie.name}=${cookie.value}`;
}

function hasError(error: string) {
  return ({ body }: { body: unknown }) => expect(body).toMatchObject({ error });
}
