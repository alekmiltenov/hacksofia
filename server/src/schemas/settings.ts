import { z } from 'zod';
import type { Settings } from '../generated/prisma/client.js';

export const settingsQuery = z.strictObject({});

const nullableDate = z.iso
  .datetime({ offset: true })
  .transform((value) => new Date(value))
  // Dates outside this range overflow the database column.
  .refine(
    (date) => date.getUTCFullYear() >= 1970 && date.getUTCFullYear() <= 9999,
  )
  .nullable();
const nullableText = z
  .string()
  .refine((value) => value.isWellFormed() && !value.includes('\0'))
  .nullable();

export const settingsPatch = z
  .strictObject({
    registrationDeadline: nullableDate,
    startsAt: nullableDate,
    endsAt: nullableDate,
    locationBg: nullableText,
    locationEn: nullableText,
    discordUrl: z
      .string()
      .regex(/^https:\/\//i)
      .pipe(z.url({ protocol: /^https$/ }))
      .nullable(),
    mentorSelectionOpensAt: nullableDate,
    submissionDeadline: nullableDate,
    themeBg: nullableText,
    themeEn: nullableText,
    themeRevealed: z.boolean(),
    bannerBg: nullableText,
    bannerEn: nullableText,
    leaderboardPublished: z.boolean(),
  })
  .partial()
  .refine((patch) => Object.keys(patch).length > 0);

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
