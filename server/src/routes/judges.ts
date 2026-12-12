import { Router } from 'express';
import { db } from '../lib/db.js';
import { requireNoBody } from '../lib/require-no-body.js';
import { judgesQuery } from '../schemas/judges.js';

export const judges = Router();

judges.get('/', requireNoBody, async (req, res) => {
  judgesQuery.parse(req.query);
  const rows = await db.judge.findMany({
    where: { isVisible: true },
    select: {
      id: true,
      name: true,
      company: true,
      bioBg: true,
      bioEn: true,
      photoUrl: true,
      isVisible: true,
    },
    orderBy: [{ name: 'asc' }, { id: 'asc' }],
  });
  return res.json({ judges: rows });
});
