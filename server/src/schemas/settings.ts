import { z } from 'zod';
import type { Settings } from '../generated/prisma/client.js';
import { httpsUrl, text } from './fields.js';

export const settingsQuery = z.strictObject({});

const nullableDate = z.iso
  .datetime({ offset: true })
  .transform((value) => new Date(value))
  // Later years overflow the database column; earlier ones are never event dates.
  .refine(
    (date) => date.getUTCFullYear() >= 1970 && date.getUTCFullYear() <= 9999,
  )
  .nullable();
const nullableText = text(1).nullable();
const nullableBanner = text(0).nullable();

export const settingsPatch = z
  .strictObject({
    registrationDeadline: nullableDate,
    startsAt: nullableDate,
    endsAt: nullableDate,
    locationBg: nullableText,
    locationEn: nullableText,
    discordUrl: httpsUrl.nullable(),
    mentorSelectionOpensAt: nullableDate,
    submissionDeadline: nullableDate,
    themeBg: nullableText,
    themeEn: nullableText,
    themeRevealed: z.boolean(),
    bannerBg: nullableBanner,
    bannerEn: nullableBanner,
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
