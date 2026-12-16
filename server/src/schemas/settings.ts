import { z } from 'zod';
import type { Settings } from '../generated/prisma/client.js';
import { httpsUrl, text } from './fields.js';

const nullableDate = z.iso
  .datetime({ offset: true })
  .transform((value) => new Date(value))
  // Later years overflow the database column; earlier ones are never event dates.
  .refine(
    (date) => date.getUTCFullYear() >= 1970 && date.getUTCFullYear() <= 9999,
  )
  .nullable();

export const settingsPatch = z
  .strictObject({
    signUpsOpen: z.boolean(),
    registrationDeadline: nullableDate,
    startsAt: nullableDate,
    endsAt: nullableDate,
    locationBg: text(1, 200).nullable(),
    locationEn: text(1, 200).nullable(),
    discordUrl: httpsUrl.nullable(),
    mentorSelectionOpensAt: nullableDate,
    submissionDeadline: nullableDate,
    themeBg: text(1, 100).nullable(),
    themeEn: text(1, 100).nullable(),
    themeRevealed: z.boolean(),
    // An empty banner hides it, so the minimum is 0.
    bannerBg: text(0, 300).nullable(),
    bannerEn: text(0, 300).nullable(),
    leaderboardPublished: z.boolean(),
    // The upper bound keeps the value inside the database column.
    prizeEuros: z.number().int().min(1).max(1_000_000_000).nullable(),
  })
  .partial()
  .refine((patch) => Object.keys(patch).length > 0);

export const settingsDefaults = {
  signUpsOpen: true,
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
  prizeEuros: 1000,
} satisfies Omit<Settings, 'id'>;
