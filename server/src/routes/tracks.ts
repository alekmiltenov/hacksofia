import { Router } from 'express';
import { db } from '../lib/db.js';
import { requireNoBody } from '../lib/require-no-body.js';
import { tracksQuery } from '../schemas/tracks.js';

export const tracks = Router();

tracks.get('/', requireNoBody, async (req, res) => {
  tracksQuery.parse(req.query);
  const rows = await db.track.findMany({
    select: { id: true, nameBg: true, nameEn: true },
    orderBy: [{ nameBg: 'asc' }, { id: 'asc' }],
  });
  return res.json({ tracks: rows });
});
