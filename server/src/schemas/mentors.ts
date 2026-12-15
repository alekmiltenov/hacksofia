import { z } from 'zod';
import { httpsUrl, id, multilineText, text } from './fields.js';

export const mentorsQuery = z.strictObject({});

const requiredText = text(1);
const optionalText = requiredText.nullish();
const optionalParagraph = multilineText(1).nullish();

export const mentorParams = z.strictObject({ id });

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
