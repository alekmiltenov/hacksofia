import { z } from 'zod';
import { text } from './fields.js';

export const trackCreate = z.strictObject({
  nameBg: text(1, 60),
  nameEn: text(1, 60).nullable().optional(),
});

export const trackPatch = trackCreate
  .partial()
  .refine((patch) => Object.keys(patch).length > 0);
