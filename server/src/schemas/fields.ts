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
// direction around, or nothing that can be seen.
const notOneLine =
  /[\p{Cc}\p{Zl}\p{Zp}\p{Bidi_Control}]|^[\p{Z}\p{M}\p{Default_Ignorable_Code_Point}]+$/u;

// Pasted text can carry characters nobody can see, and spaces that look plain.
const invisible = /[\u00AD\u200B\u2060\u2800\uFEFF]/g;
const spaces = /\p{Zs}+/gu;

// Saves the text the way it shows, so two names that look the same are the same.
// NFC: й can arrive as one character or as и with an accent. It comes last,
// because an invisible character between the two keeps them apart.
export function text(min: number, max: number) {
  return z
    .string()
    .overwrite((value) =>
      value.replace(invisible, '').replace(spaces, ' ').normalize('NFC'),
    )
    .pipe(multilineText(min, max).refine((value) => !notOneLine.test(value)));
}

// Length counts code points, so emoji and other astral characters count once.
export function multilineText(min: number, max: number) {
  return cleanText.superRefine((value, ctx) => {
    const length = [...value].length;
    if (length < min) {
      ctx.addIssue({ code: 'too_small', origin: 'string', minimum: min });
    }
    if (length > max) {
      ctx.addIssue({ code: 'too_big', origin: 'string', maximum: max });
    }
  });
}

export const httpsUrl = cleanText
  .max(500)
  .regex(/^https:\/\//i)
  .refine((url) => !/[\s\p{Cc}]/u.test(url))
  .pipe(z.url({ protocol: /^https$/ }));
