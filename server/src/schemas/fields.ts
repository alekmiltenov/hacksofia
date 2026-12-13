import { z } from 'zod';

export const id = z.string().regex(/^[A-Za-z0-9_-]+$/);

// Postgres rejects NUL, and lone surrogates would be stored altered.
const cleanText = z
  .string()
  .trim()
  .refine((value) => value.isWellFormed() && !value.includes('\0'));

// Length counts code points, so emoji and other astral characters count once.
export function text(min: number, max?: number) {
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
