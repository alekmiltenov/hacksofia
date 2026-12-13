import { z } from 'zod';

const cleanText = z
  .string()
  .refine((value) => value.isWellFormed() && !value.includes('\0'));
const id = z.string().regex(/^[A-Za-z0-9_-]+$/);

export const resultsQuery = z.strictObject({});
export const resultParams = z.strictObject({ id });
export const resultCreate = z.strictObject({
  teamId: id,
  place: z.int32().min(1).nullish(),
  awardBg: cleanText.max(100).nullish(),
  awardEn: cleanText.max(100).nullish(),
  note: cleanText.max(300).nullish(),
  order: z.int32(),
});
export const resultPatch = resultCreate
  .partial()
  .refine((patch) => Object.keys(patch).length > 0);
