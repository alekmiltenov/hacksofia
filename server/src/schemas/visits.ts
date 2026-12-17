import { z } from 'zod';
import { text } from './fields.js';

// Parts of the home page, and the other pages as a whole.
const section = z.enum([
  'hero',
  'facts',
  'how',
  'sponsors',
  'teams',
  'signUp',
  'faq',
  'teamsPage',
  'teamPage',
  'mentorsPage',
  'leaderboardPage',
  'hackerPage',
  'accountPage',
  'joinPage',
  'signInPage',
  'legalPage',
]);

// Whoever made the link wrote its utm_source, so a strange one is left out
// instead of losing the visit.
const sourceName = text(1, 50)
  .transform((name) => name.toLowerCase())
  .nullable()
  .catch(null);

export const visitReport = z.strictObject({
  utmSource: sourceName,
  referrer: z
    .string()
    .max(253)
    .regex(/^[a-z0-9.-]+$/)
    .nullable()
    .catch(null),
  hasInteracted: z.boolean(),
  seconds: z.partialRecord(section, z.int().min(1).max(86_400)),
});

export const statisticsQuery = z.strictObject({
  days: z.enum(['7', '30', '90']).transform(Number),
});
