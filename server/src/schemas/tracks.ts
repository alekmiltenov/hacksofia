import { z } from 'zod';

export const tracksQuery = z.strictObject({});
export const trackParams = z.strictObject({
  id: z.string().regex(/^[A-Za-z0-9_-]+$/),
});

const cleanText = z
  .string()
  .trim()
  .refine((value) => value.isWellFormed() && !value.includes('\0'));

// Length counts code points, so emoji and other astral characters count once.
function textBetween(min: number, max: number) {
  return cleanText.superRefine((text, ctx) => {
    const length = [...text].length;
    if (length < min) {
      ctx.addIssue({ code: 'too_small', origin: 'string', minimum: min });
    }
    if (length > max) {
      ctx.addIssue({ code: 'too_big', origin: 'string', maximum: max });
    }
  });
}

export const trackCreate = z.strictObject({
  nameBg: textBetween(1, 60),
  nameEn: textBetween(0, 60).nullable().optional(),
});

export const trackPatch = trackCreate
  .partial()
  .refine((patch) => Object.keys(patch).length > 0);
