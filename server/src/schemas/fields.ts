import { z } from 'zod';

export const id = z.string().regex(/^[A-Za-z0-9_-]+$/);

export const noInput = z.strictObject({});
export const idParams = z.strictObject({ id });
export const userIdInput = z.strictObject({ userId: id });

// Postgres rejects NUL, and lone surrogates would be stored altered.
const cleanText = z
  .string()
  .trim()
  .refine((value) => value.isWellFormed() && !value.includes('\0'));

// Line breaks and other control characters, marks that turn the writing
// direction around, spaces and hyphens nobody can see, or nothing that can be seen.
const notOneLine =
  /[\p{Cc}\p{Zl}\p{Zp}\p{Bidi_Control}\u00AD\u200B\u2060\u2800\uFEFF]|^[\p{Z}\p{M}\p{Default_Ignorable_Code_Point}]+$/u;

export function text(min: number, max?: number) {
  return multilineText(min, max).refine((value) => !notOneLine.test(value));
}

// Length counts code points, so emoji and other astral characters count once.
export function multilineText(min: number, max?: number) {
  return cleanText.superRefine((value, ctx) => {
    const length = [...value].length;
    if (length < min) {
      ctx.addIssue({ code: 'too_small', origin: 'string', minimum: min });
    }
    if (max !== undefined && length > max) {
      ctx.addIssue({ code: 'too_big', origin: 'string', maximum: max });
    }
  });
}

export const httpsUrl = cleanText
  .max(500)
  .regex(/^https:\/\//i)
  .refine((url) => !/[\s\p{Cc}]/u.test(url))
  .pipe(z.url({ protocol: /^https$/ }));
