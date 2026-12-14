import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { app } from '../app.js';
import { db } from '../lib/db.js';

const teamId = randomUUID();
const teamless = {
  id: randomUUID(),
  name: 'Public Profile',
  school: 'Example School',
  grade: '10',
  skills: ['backend'],
  github: 'example-handle',
  bio: 'Looking for teammates.',
  avatar: null,
};
const member = {
  id: randomUUID(),
  name: 'Team Member',
  school: null,
  grade: null,
  skills: [],
  github: null,
  bio: null,
  avatar: null,
};
const newParticipant = {
  id: randomUUID(),
  name: '',
  school: null,
  grade: null,
  skills: [],
  github: null,
  bio: null,
  avatar: null,
  lookingForTeam: true,
};

beforeAll(async () => {
  await db.$transaction(async (tx) => {
    await tx.user.create({
      data: {
        ...teamless,
        email: `${teamless.id}@example.com`,
        emailVerified: true,
        phone: '+359888000111',
        tshirtSize: 'M',
        allergies: 'Nuts',
        locale: 'en',
        role: 'admin',
        image: 'https://example.com/avatar.png',
      },
    });
    await tx.user.create({
      data: { ...member, email: `${member.id}@example.com` },
    });
    await tx.user.create({
      data: {
        id: newParticipant.id,
        name: newParticipant.name,
        email: `${newParticipant.id}@example.com`,
      },
    });
    await tx.team.create({
      data: {
        id: teamId,
        name: `Team ${teamId.slice(0, 8)}`,
        leaderId: member.id,
        inviteToken: randomUUID(),
      },
    });
    await tx.user.update({ where: { id: member.id }, data: { teamId } });
  });
});

afterAll(async () => {
  await db.$transaction([
    db.team.deleteMany({ where: { id: teamId } }),
    db.user.deleteMany({
      where: { id: { in: [teamless.id, member.id, newParticipant.id] } },
    }),
  ]);
});

describe('people', () => {
  it('lets anonymous callers look up profiles through the public fields only', async () => {
    await request(app)
      .get(`/api/people/${teamless.id}`)
      .expect(200, { person: { ...teamless, lookingForTeam: true } });
    await request(app)
      .get(`/api/people/${member.id}`)
      .expect(200, { person: { ...member, lookingForTeam: false } });
    await request(app)
      .get(`/api/people/${newParticipant.id}`)
      .expect(200, { person: newParticipant });
  });

  it('lists public profiles with or without the teamless filter', async () => {
    const all = await request(app).get('/api/people').expect(200);
    const { people } = all.body as { people: unknown[] };
    expect(people).toContainEqual({ ...teamless, lookingForTeam: true });
    expect(people).toContainEqual({ ...member, lookingForTeam: false });
    expect(people).toContainEqual(newParticipant);

    const filtered = await request(app)
      .get('/api/people?lookingForTeam=true')
      .expect(200);
    const { people: teamlessPeople } = filtered.body as { people: unknown[] };
    expect(teamlessPeople).toContainEqual({
      ...teamless,
      lookingForTeam: true,
    });
    expect(teamlessPeople).toContainEqual(newParticipant);
    expect(teamlessPeople).not.toContainEqual(
      expect.objectContaining({ id: member.id }),
    );
  });

  it.each([
    ['/api/people?extra=true', 'extra', 'unknown_field'],
    ['/api/people?lookingForTeam=false', 'lookingForTeam', 'invalid'],
    [
      '/api/people?lookingForTeam=true&lookingForTeam=true',
      'lookingForTeam',
      'invalid',
    ],
    [
      `/api/people/${teamless.id}?lookingForTeam=true`,
      'lookingForTeam',
      'unknown_field',
    ],
    ['/api/people/%20', 'id', 'invalid'],
    ['/api/people/%ZZ', 'id', 'invalid'],
  ])('rejects invalid input in %s', async (path, field, code) => {
    const response = await request(app).get(path).expect(400);
    expect(response.body).toMatchObject({
      error: 'validation_failed',
      fields: { [field]: code },
    });
  });

  it('rejects a request body', async () => {
    const response = await request(app).get('/api/people').send({}).expect(400);
    expect(response.body).toMatchObject({ error: 'validation_failed' });
  });

  it('returns 404 for an unknown profile ID', async () => {
    const response = await request(app)
      .get(`/api/people/${randomUUID()}`)
      .expect(404);
    expect(response.body).toMatchObject({ error: 'not_found' });
  });
});
