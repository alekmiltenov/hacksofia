import { z } from 'zod';
import { httpsUrl, multilineText, text } from './fields.js';

const requiredText = text(1);
const optionalText = requiredText.nullish();
const optionalParagraph = multilineText(1).nullish();

export const mentorWrite = z.strictObject({
  name: requiredText,
  company: optionalText,
  expertiseBg: requiredText,
  expertiseEn: optionalText,
  bioBg: optionalParagraph,
  bioEn: optionalParagraph,
  contact: optionalText,
  photoUrl: httpsUrl.nullish(),
  maxTeams: z.int32().min(1).optional(),
  isVisible: z.boolean().optional(),
});

export const mentorPatch = mentorWrite
  .partial()
  .refine((patch) => Object.keys(patch).length > 0);
