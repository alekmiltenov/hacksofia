import { z } from 'zod';
import { httpsUrl, id, text } from './fields.js';

export const adminJudgesQuery = z.strictObject({});
export const judgeParams = z.strictObject({ id });

const judgeFields = {
  name: text(2, 100),
  company: text(1, 100).nullable(),
  bioBg: text(1, 1000).nullable(),
  bioEn: text(1, 1000).nullable(),
  photoUrl: httpsUrl.nullable(),
  isVisible: z.boolean(),
};

export const judgeCreate = z
  .strictObject(judgeFields)
  .partial()
  .required({ name: true });

export const judgePatch = z
  .strictObject(judgeFields)
  .partial()
  .refine((patch) => Object.keys(patch).length > 0);
