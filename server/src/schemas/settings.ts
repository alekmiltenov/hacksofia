import { z } from 'zod';
import type { Settings } from '../generated/prisma/client.js';

export const settingsQuery = z.strictObject({});

const nullableDate = z.iso
  .datetime({ offset: true })
  .transform((value) => new Date(value))
  // Later years overflow the database column; earlier ones are never event dates.
  .refine(
    (date) => date.getUTCFullYear() >= 1970 && date.getUTCFullYear() <= 9999,
  )
  .nullable();
// Postgres rejects NUL, and lone surrogates would be stored altered.
const cleanText = z
  .string()
  .refine((value) => value.isWellFormed() && !value.includes('\0'));
const nullableText = cleanText.nullable();

export const settingsPatch = z
  .strictObject({
    registrationDeadline: nullableDate,
    startsAt: nullableDate,
    endsAt: nullableDate,
    locationBg: nullableText,
    locationEn: nullableText,
    discordUrl: cleanText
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
