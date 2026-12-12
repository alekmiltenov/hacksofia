import { z } from 'zod';
import type { Settings } from '../generated/prisma/client.js';

export const settingsQuery = z.strictObject({});

export const settingsDefaults = {
  registrationDeadline: null,
  startsAt: null,
  endsAt: null,
  locationBg: null,
  locationEn: null,
  discordUrl: null,
  mentorSelectionOpensAt: null,
  submissionDeadline: null,
  themeBg: null,
  themeEn: null,
  themeRevealed: false,
  bannerBg: null,
  bannerEn: null,
  leaderboardPublished: false,
} satisfies Omit<Settings, 'id'>;
