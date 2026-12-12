import { Router } from 'express';
import { db } from '../lib/db.js';
import { requireNoBody } from '../lib/require-no-body.js';
import { sponsorsQuery } from '../schemas/sponsors.js';

export const sponsors = Router();

sponsors.get('/', requireNoBody, async (req, res) => {
  sponsorsQuery.parse(req.query);
  const rows = await db.sponsor.findMany({
    where: { isVisible: true },
    select: {
      id: true,
      name: true,
      tier: true,
      logoUrl: true,
      websiteUrl: true,
      isVisible: true,
    },
    orderBy: [{ tier: 'asc' }, { name: 'asc' }, { id: 'asc' }],
  });
  return res.json({ sponsors: rows });
});
