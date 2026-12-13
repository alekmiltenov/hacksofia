import { Router } from 'express';
import { db } from '../lib/db.js';
import { requireNoBody } from '../lib/require-no-body.js';
import { resultsQuery } from '../schemas/results.js';

export const leaderboard = Router();

leaderboard.get('/', requireNoBody, async (req, res) => {
  resultsQuery.parse(req.query);
  res.set('Cache-Control', 'no-store');
  const response = await db.$transaction(
    async (tx) => {
      const settings = await tx.settings.findUnique({
        where: { id: 1 },
        select: { leaderboardPublished: true },
      });
      if (!settings?.leaderboardPublished) {
        return { published: false };
      }

      const results = await tx.result.findMany({
        orderBy: [{ order: 'asc' }, { id: 'asc' }],
        include: {
          team: {
            select: { id: true, name: true, projectTitle: true, repoUrl: true },
          },
        },
      });
      return { published: true, results };
    },
    { isolationLevel: 'RepeatableRead' },
  );
  return res.json(response);
});
