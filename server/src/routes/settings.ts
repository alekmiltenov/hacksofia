import { Router } from 'express';
import { db } from '../lib/db.js';
import { requireNoBody } from '../lib/require-no-body.js';
import { settingsQuery } from '../schemas/settings.js';

export const settings = Router();

settings.get('/', requireNoBody, async (req, res) => {
  settingsQuery.parse(req.query);
  const row = await db.settings.findUnique({
    where: { id: 1 },
    omit: { id: true },
  });
  const isThemeRevealed = row?.themeRevealed ?? false;
  return res.json({
    settings: {
      registrationDeadline: row?.registrationDeadline ?? null,
      startsAt: row?.startsAt ?? null,
      endsAt: row?.endsAt ?? null,
      locationBg: row?.locationBg ?? null,
      locationEn: row?.locationEn ?? null,
      discordUrl: row?.discordUrl ?? null,
      mentorSelectionOpensAt: row?.mentorSelectionOpensAt ?? null,
      submissionDeadline: row?.submissionDeadline ?? null,
      themeBg: isThemeRevealed ? (row?.themeBg ?? null) : null,
      themeEn: isThemeRevealed ? (row?.themeEn ?? null) : null,
      themeRevealed: isThemeRevealed,
      // An empty banner means no banner.
      bannerBg: row?.bannerBg || null,
      bannerEn: row?.bannerEn || null,
      leaderboardPublished: row?.leaderboardPublished ?? false,
    },
  });
});
