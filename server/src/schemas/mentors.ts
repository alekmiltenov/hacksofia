import { z } from 'zod';
import { httpsUrl, multilineText, text } from './fields.js';

export const mentorWrite = z.strictObject({
  name: text(2, 100),
  company: text(1, 100).nullish(),
  expertiseBg: text(1, 200),
  expertiseEn: text(1, 200).nullish(),
  bioBg: multilineText(1, 1000).nullish(),
  bioEn: multilineText(1, 1000).nullish(),
  contact: text(1, 200).nullish(),
  photoUrl: httpsUrl.nullish(),
  maxTeams: z.int32().min(1).optional(),
  isVisible: z.boolean().optional(),
});

export const mentorPatch = mentorWrite
  .partial()
  .refine((patch) => Object.keys(patch).length > 0);
