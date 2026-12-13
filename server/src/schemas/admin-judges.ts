import { z } from 'zod';

export const adminJudgesQuery = z.strictObject({});
export const judgeParams = z.strictObject({
  id: z.string().regex(/^[A-Za-z0-9_-]+$/),
});

// Postgres rejects NUL, and lone surrogates would be stored altered.
function cleanText() {
  return z
    .string()
    .trim()
    .refine((text) => text.isWellFormed() && !text.includes('\0'));
}

// Length counts code points, so emoji and other astral characters count once.
function textBetween(min: number, max: number) {
  return cleanText().superRefine((text, ctx) => {
    const length = [...text].length;
    if (length < min) {
      ctx.addIssue({ code: 'too_small', origin: 'string', minimum: min });
    }
    if (length > max) {
      ctx.addIssue({ code: 'too_big', origin: 'string', maximum: max });
    }
  });
}

const judgeFields = {
  name: textBetween(2, 100),
  company: textBetween(1, 100).nullable(),
  bioBg: textBetween(1, 1000).nullable(),
  bioEn: textBetween(1, 1000).nullable(),
  photoUrl: cleanText()
    .max(500)
    .regex(/^https:\/\//i)
    .refine((url) => !/[\s\p{Cc}]/u.test(url))
    .pipe(z.url({ protocol: /^https$/ }))
    .nullable(),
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
