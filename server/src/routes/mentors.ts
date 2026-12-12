import { Router } from 'express';
import { db } from '../lib/db.js';
import { requireNoBody } from '../lib/require-no-body.js';
import { mentorsQuery } from '../schemas/mentors.js';

export const mentors = Router();

mentors.get('/', requireNoBody, async (req, res) => {
  mentorsQuery.parse(req.query);
  const rows = await db.mentor.findMany({
    where: { isVisible: true },
    select: {
      id: true,
      name: true,
      company: true,
      expertiseBg: true,
      expertiseEn: true,
      bioBg: true,
      bioEn: true,
      contact: true,
      photoUrl: true,
      maxTeams: true,
      isVisible: true,
      _count: { select: { teams: true } },
    },
    orderBy: [{ name: 'asc' }, { id: 'asc' }],
  });
  const list = rows.map(({ _count, ...mentor }) => ({
    ...mentor,
    freeSpots: Math.max(0, mentor.maxTeams - _count.teams),
  }));
  return res.json({ mentors: list });
});
