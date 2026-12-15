import request from 'supertest';
import { beforeEach, expect, it } from 'vitest';
import { app } from '../app.js';
import { db } from '../lib/db.js';
import { login } from '../../test/join-requests.js';
import {
  adminCookie,
  memberId,
  setupAdminTeams,
  teamId,
  teamPath,
  teamsPath,
  write,
} from '../../test/admin-teams.js';

setupAdminTeams();

const mentorId = `${teamId}-mentor`;

beforeEach(async () => {
  await db.mentor.create({
    data: { id: mentorId, name: 'Hidden mentor', expertiseBg: 'Уеб' },
  });
  await db.team.update({ where: { id: teamId }, data: { mentorId } });
});

it('leaves a hidden mentor out of the public team list and team page', async () => {
  const single = await request(app).get(`/api/teams/${teamId}`).expect(200);
  expect(single.body).toMatchObject({ team: { mentor: { id: mentorId } } });
  const list = await request(app).get('/api/teams').expect(200);
  const { teams } = list.body as { teams: { id: string; mentor: unknown }[] };
  expect(teams.find(({ id }) => id === teamId)?.mentor).toMatchObject({
    id: mentorId,
  });

  await db.mentor.update({
    where: { id: mentorId },
    data: { isVisible: false },
  });

  const hiddenSingle = await request(app)
    .get(`/api/teams/${teamId}`)
    .expect(200);
  expect(hiddenSingle.body).toMatchObject({ team: { mentor: null } });
  const hiddenList = await request(app).get('/api/teams').expect(200);
  const hiddenTeams = (
    hiddenList.body as { teams: { id: string; mentor: unknown }[] }
  ).teams;
  expect(hiddenTeams.find(({ id }) => id === teamId)?.mentor).toBeNull();
});

it('still shows a hidden mentor to the team in GET /api/me', async () => {
  await db.mentor.update({
    where: { id: mentorId },
    data: { isVisible: false },
  });
  const me = await request(app)
    .get('/api/me')
    .set('Cookie', await login(memberId))
    .expect(200);
  expect(me.body).toMatchObject({
    team: { id: teamId, mentor: { id: mentorId } },
  });
});

it('shows a hidden mentor to admins, and saving another field keeps it', async () => {
  await db.mentor.update({
    where: { id: mentorId },
    data: { isVisible: false },
  });
  const list = await request(app)
    .get(teamsPath)
    .set('Cookie', adminCookie)
    .expect(200);
  const { teams } = list.body as { teams: { id: string; mentor: unknown }[] };
  expect(teams.find(({ id }) => id === teamId)?.mentor).toMatchObject({
    id: mentorId,
  });

  const saved = await write('patch', teamPath)
    .send({ projectTitle: 'New title' })
    .expect(200);
  expect(saved.body).toMatchObject({
    team: { mentor: { id: mentorId }, project: { title: 'New title' } },
  });
  expect(await db.team.findUnique({ where: { id: teamId } })).toMatchObject({
    mentorId,
  });
});

it('keeps the admin team list for admins only', async () => {
  await request(app).get(teamsPath).expect(401);
  await request(app)
    .get(teamsPath)
    .set('Cookie', await login(memberId))
    .expect(403);
});
