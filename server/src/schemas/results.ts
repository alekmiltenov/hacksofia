import { z } from 'zod';
import { id, multilineText, text } from './fields.js';

export const resultsQuery = z.strictObject({});
export const resultParams = z.strictObject({ id });
export const resultCreate = z.strictObject({
  teamId: id,
  place: z.int32().min(1).nullish(),
  awardBg: text(1, 100).nullish(),
  awardEn: text(1, 100).nullish(),
  note: multilineText(1, 300).nullish(),
  order: z.int32(),
});
export const resultPatch = resultCreate
  .partial()
  .refine((patch) => Object.keys(patch).length > 0);
export const resultsOrder = z.strictObject({
  resultIds: z
    .array(id)
    .refine((resultIds) => new Set(resultIds).size === resultIds.length),
});
