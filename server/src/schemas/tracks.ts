import { z } from 'zod';
import { id, text } from './fields.js';

export const tracksQuery = z.strictObject({});
export const trackParams = z.strictObject({ id });

export const trackCreate = z.strictObject({
  nameBg: text(1, 60),
  nameEn: text(1, 60).nullable().optional(),
});

export const trackPatch = trackCreate
  .partial()
  .refine((patch) => Object.keys(patch).length > 0);
