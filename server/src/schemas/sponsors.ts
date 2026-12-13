import { z } from 'zod';

export const sponsorsQuery = z.strictObject({});

export const sponsorParams = z.strictObject({
  id: z.string().regex(/^[A-Za-z0-9_-]+$/),
});

// Postgres rejects NUL, and lone surrogates would be stored altered.
const cleanText = z
  .string()
  .trim()
  .refine((value) => value.isWellFormed() && !value.includes('\0'));

const httpsUrl = cleanText
  .regex(/^https:\/\//i)
  .pipe(z.url({ protocol: /^https$/ }))
  .nullable();

const sponsorFields = {
  name: cleanText.min(1).max(100),
  tier: z.enum(['alpha', 'beta', 'gamma', 'partner']),
  logoUrl: httpsUrl,
  websiteUrl: httpsUrl,
  isVisible: z.boolean(),
};

export const sponsorCreate = z.strictObject({
  name: sponsorFields.name,
  tier: sponsorFields.tier,
  logoUrl: sponsorFields.logoUrl.optional(),
  websiteUrl: sponsorFields.websiteUrl.optional(),
  isVisible: sponsorFields.isVisible.default(true),
});

export const sponsorPatch = z
  .strictObject(sponsorFields)
  .partial()
  .refine((patch) => Object.keys(patch).length > 0);
