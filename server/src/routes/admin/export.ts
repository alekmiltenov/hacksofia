import { Router } from 'express';
import { getRole } from '../../lib/roles.js';
import { toCsv } from '../../lib/csv.js';
import { db } from '../../lib/db.js';
import { requireNoBody } from '../../lib/require-no-body.js';
import { noInput } from '../../schemas/fields.js';

export const adminExport = Router();

adminExport.get('/participants.csv', requireNoBody, async (req, res) => {
  noInput.parse(req.query);
  const users = await db.user.findMany({
    select: {
      name: true,
      email: true,
      emailVerified: true,
      school: true,
      grade: true,
      skills: true,
      github: true,
      bio: true,
      tshirtSize: true,
      allergies: true,
      phone: true,
      locale: true,
      role: true,
      team: { select: { name: true } },
      createdAt: true,
    },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
  });
  const header = [
    'name',
    'email',
    'school',
    'grade',
    'skills',
    'github',
    'bio',
    'tshirtSize',
    'allergies',
    'phone',
    'locale',
    'role',
    'team',
    'createdAt',
  ];
  const rows = users.map((user) => [
    user.name,
    user.email,
    user.school,
    user.grade,
    user.skills.join(', '),
    user.github,
    user.bio,
    user.tshirtSize,
    user.allergies,
    user.phone,
    user.locale,
    getRole(user),
    user.team?.name ?? null,
    user.createdAt.toISOString(),
  ]);
  res.type('text/csv; charset=utf-8');
  res.set('Content-Disposition', 'attachment; filename="participants.csv"');
  return res.send(toCsv(header, rows));
});

adminExport.get('/teams.csv', requireNoBody, async (req, res) => {
  noInput.parse(req.query);
  const teams = await db.team.findMany({
    select: {
      name: true,
      leader: { select: { name: true, email: true } },
      members: {
        select: { name: true, email: true },
        orderBy: [{ name: 'asc' }, { email: 'asc' }],
      },
      track: { select: { nameBg: true } },
      mentor: { select: { name: true } },
      projectTitle: true,
      projectDescription: true,
      repoUrl: true,
      websiteUrl: true,
      createdAt: true,
    },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
  });
  const header = [
    'name',
    'leaderName',
    'leaderEmail',
    'memberCount',
    'members',
    'track',
    'mentor',
    'projectTitle',
    'projectDescription',
    'repoUrl',
    'websiteUrl',
    'createdAt',
  ];
  const rows = teams.map((team) => [
    team.name,
    team.leader.name,
    team.leader.email,
    team.members.length,
    team.members.map((member) => member.name || member.email).join('; '),
    team.track?.nameBg ?? null,
    team.mentor?.name ?? null,
    team.projectTitle,
    team.projectDescription,
    team.repoUrl,
    team.websiteUrl,
    team.createdAt.toISOString(),
  ]);
  res.type('text/csv; charset=utf-8');
  res.set('Content-Disposition', 'attachment; filename="teams.csv"');
  return res.send(toCsv(header, rows));
});
