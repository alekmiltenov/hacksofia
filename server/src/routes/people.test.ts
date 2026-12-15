import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { app } from '../app.js';
import { db } from '../lib/db.js';
import { TERMS_VERSION } from '../schemas/profile.js';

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
  school: 'Example School',
  grade: '10',
  skills: ['backend'],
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
const completeProfile = {
  name: 'Complete Profile',
  school: 'Example School',
  grade: '10',
  skills: ['backend'],
  phone: '+359888000222',
  tshirtSize: 'M',
  termsVersion: TERMS_VERSION,
  termsAcceptedAt: '2026-12-15T10:00:00.000Z',
  allergiesConsentAt: '2026-12-15T10:00:00.000Z',
  emailVerified: true,
};
const participant = { ...teamless, id: randomUUID() };
const masterId = randomUUID();

beforeAll(async () => {
  await db.$transaction(async (tx) => {
    await tx.user.create({
      data: {
        ...teamless,
        email: `${teamless.id}@example.com`,
        emailVerified: true,
        phone: '+359888000111',
        tshirtSize: 'M',
        termsVersion: TERMS_VERSION,
        allergies: 'Nuts',
        locale: 'en',
        role: 'admin',
        image: 'https://example.com/avatar.png',
      },
    });
    await tx.user.create({
      data: {
        ...completeProfile,
        ...member,
        email: `${member.id}@example.com`,
      },
    });
    await tx.user.create({
      data: {
        ...completeProfile,
        ...participant,
        email: `${participant.id}@example.com`,
        allergies: 'Nuts',
      },
    });
    // The master admin's stored role stays `participant`; only the email marks them.
    await tx.user.create({
      data: {
        ...completeProfile,
        id: masterId,
        email: 'master@example.com',
      },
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
      where: {
        id: {
          in: [
            teamless.id,
            member.id,
            newParticipant.id,
            participant.id,
            masterId,
          ],
        },
      },
    }),
  ]);
});

describe('people', () => {
  it('lets anonymous callers look up profiles through the public fields only', async () => {
    await request(app)
      .get(`/api/people/${participant.id}`)
      .expect(200, { person: { ...participant, lookingForTeam: true } });
    await request(app)
      .get(`/api/people/${member.id}`)
      .expect(200, { person: { ...member, lookingForTeam: false } });
    await request(app)
      .get(`/api/people/${newParticipant.id}`)
      .expect(200, { person: newParticipant });
  });

  it('never says an admin or the master admin is looking for a team', async () => {
    await request(app)
      .get(`/api/people/${teamless.id}`)
      .expect(200, { person: { ...teamless, lookingForTeam: false } });
    const { name, school, grade, skills } = completeProfile;
    await request(app)
      .get(`/api/people/${masterId}`)
      .expect(200, {
        person: {
          id: masterId,
          name,
          school,
          grade,
          skills,
          github: null,
          bio: null,
          avatar: null,
          lookingForTeam: false,
        },
      });
  });

  it('lists only participants who can join a team when filtered', async () => {
    const response = await request(app)
      .get('/api/people?lookingForTeam=true')
      .expect(200);
    const { people } = response.body as { people: { id: string }[] };
    // An exact match also proves that no private field is returned.
    expect(people).toContainEqual({ ...participant, lookingForTeam: true });
    const ids = people.map((person) => person.id);
    // `teamless` is an admin with a complete profile; `member` has a team.
    for (const id of [teamless.id, masterId, newParticipant.id, member.id]) {
      expect(ids).not.toContain(id);
    }
  });

  it.each([
    ['/api/people', 'lookingForTeam', 'invalid'],
    ['/api/people?lookingForTeam=true&extra=true', 'extra', 'unknown_field'],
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
