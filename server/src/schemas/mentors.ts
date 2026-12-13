import { z } from 'zod';

export const mentorsQuery = z.strictObject({});

const text = z
  .string()
  .trim()
  .min(1)
  .refine((value) => value.isWellFormed() && !value.includes('\0'));
const optionalText = text.nullish();

export const mentorParams = z.strictObject({
  id: z.string().regex(/^[A-Za-z0-9_-]+$/),
});

export const mentorWrite = z.strictObject({
  name: text,
  company: optionalText,
  expertiseBg: text,
  expertiseEn: optionalText,
  bioBg: optionalText,
  bioEn: optionalText,
  contact: optionalText,
  photoUrl: text
    .regex(/^https:\/\//i)
    .pipe(z.url({ protocol: /^https$/ }))
    .nullish(),
  maxTeams: z.int32().min(1).optional(),
  isVisible: z.boolean().optional(),
});

export const mentorPatch = mentorWrite
  .partial()
  .refine((patch) => Object.keys(patch).length > 0);
