import { z } from 'zod';
import { httpsUrl, multilineText, text } from './fields.js';

const judgeFields = {
  name: text(2, 100),
  company: text(1, 100).nullable(),
  bioBg: multilineText(1, 1000).nullable(),
  bioEn: multilineText(1, 1000).nullable(),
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
