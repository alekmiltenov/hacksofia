import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { app } from '../app.js';
import { db } from '../lib/db.js';

beforeEach(clearData);
afterEach(clearData);

describe('GET /api/mentors', () => {
  it('returns an empty list when there are no mentors', async () => {
    await request(app).get('/api/mentors').expect(200, { mentors: [] });
  });

  it('returns visible mentors ordered by name with all public fields', async () => {
    const zed = await db.mentor.create({
      data: { name: 'Zed', expertiseBg: 'Бекенд' },
    });
    const ada = await db.mentor.create({
      data: {
        name: 'Ada',
        company: 'Example Ltd',
        expertiseBg: 'Изкуствен интелект',
        expertiseEn: 'AI',
        bioBg: 'Биография',
        bioEn: 'Bio',
        contact: 'Discord: @ada',
        photoUrl: 'https://example.com/ada.png',
        maxTeams: 3,
      },
    });
    await db.mentor.create({
      data: { name: 'Hidden', expertiseBg: 'Скрит', isVisible: false },
    });

    await request(app)
      .get('/api/mentors')
      .expect(200, {
        mentors: [
          {
            id: ada.id,
            name: 'Ada',
            company: 'Example Ltd',
            expertiseBg: 'Изкуствен интелект',
            expertiseEn: 'AI',
            bioBg: 'Биография',
            bioEn: 'Bio',
            contact: 'Discord: @ada',
            photoUrl: 'https://example.com/ada.png',
            maxTeams: 3,
            isVisible: true,
            freeSpots: 3,
          },
          {
            id: zed.id,
            name: 'Zed',
            company: null,
            expertiseBg: 'Бекенд',
            expertiseEn: null,
            bioBg: null,
            bioEn: null,
            contact: null,
            photoUrl: null,
            maxTeams: 1,
            isVisible: true,
            freeSpots: 1,
          },
        ],
      });
  });

  it('subtracts the teams that picked a mentor from freeSpots', async () => {
    const open = await db.mentor.create({
      data: { name: 'A open', expertiseBg: 'А', maxTeams: 2 },
    });
    const partial = await db.mentor.create({
      data: { name: 'B partial', expertiseBg: 'Б', maxTeams: 2 },
    });
    const full = await db.mentor.create({
      data: { name: 'C full', expertiseBg: 'В', maxTeams: 1 },
    });
    await createTeam(partial.id);
    await createTeam(full.id);

    const response = await request(app).get('/api/mentors').expect(200);
    const { mentors } = response.body as {
      mentors: { id: string; freeSpots: number }[];
    };
    expect(mentors.map(({ id, freeSpots }) => ({ id, freeSpots }))).toEqual([
      { id: open.id, freeSpots: 2 },
      { id: partial.id, freeSpots: 1 },
      { id: full.id, freeSpots: 0 },
    ]);
  });

  it('never reports negative freeSpots', async () => {
    const mentor = await db.mentor.create({
      data: { name: 'Over', expertiseBg: 'Е', maxTeams: 1 },
    });
    await createTeam(mentor.id);
    await createTeam(mentor.id);

    const response = await request(app).get('/api/mentors').expect(200);
    const { mentors } = response.body as { mentors: { freeSpots: number }[] };
    expect(mentors[0]?.freeSpots).toBe(0);
  });

  it('clears Team.mentorId when a mentor is deleted', async () => {
    const mentor = await db.mentor.create({
      data: { name: 'Gone', expertiseBg: 'Г' },
    });
    const teamId = await createTeam(mentor.id);

    await db.mentor.delete({ where: { id: mentor.id } });

    await expect(
      db.team.findUnique({ where: { id: teamId } }),
    ).resolves.toMatchObject({
      mentorId: null,
    });
  });

  it('rejects query parameters', async () => {
    const response = await request(app)
      .get('/api/mentors?debug=true')
      .expect(400);
    expect(response.body).toMatchObject({
      error: 'validation_failed',
      fields: { debug: 'unknown_field' },
    });
  });

  it('rejects a request body', async () => {
    await request(app)
      .get('/api/mentors')
      .send({ debug: true })
      .expect(400)
      .expect(({ body }) => {
        expect(body).toMatchObject({ error: 'validation_failed' });
      });
  });
});

async function createTeam(mentorId: string) {
  const id = randomUUID();
  await db.$transaction(async (tx) => {
    await tx.user.create({
      data: { id, name: 'Leader', email: `${id}@example.com` },
    });
    await tx.team.create({
      data: {
        id,
        name: `Team ${id.slice(0, 8)}`,
        leaderId: id,
        inviteToken: id,
        mentorId,
      },
    });
    await tx.user.update({ where: { id }, data: { teamId: id } });
  });
  return id;
}

async function clearData() {
  await db.team.deleteMany();
  await db.user.deleteMany();
  await db.mentor.deleteMany();
}
