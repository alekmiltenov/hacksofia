import { z } from 'zod';
import { httpsUrl, id, text } from './fields.js';

export const sponsorsQuery = z.strictObject({});

export const sponsorParams = z.strictObject({ id });

const nullableUrl = httpsUrl.nullable();

const sponsorFields = {
  name: text(1, 100),
  tier: z.enum(['alpha', 'beta', 'gamma', 'partner']),
  logoUrl: nullableUrl,
  websiteUrl: nullableUrl,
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
