import { z } from 'zod';

export const id = z.string().regex(/^[A-Za-z0-9_-]+$/);

// Postgres rejects NUL, and lone surrogates would be stored altered.
const cleanText = z
  .string()
  .trim()
  .refine((value) => value.isWellFormed() && !value.includes('\0'));

// A name must stay one readable line: no line breaks or other control
// characters, and no marks that turn the writing direction around. The joiners
// of emoji and the combining marks of every script are fine, but the text needs
// at least one character that can be seen.
const hiddenCharacters =
  /[\p{Cc}\u2028\u2029\u061C\u200E\u200F\u202A-\u202E\u2066-\u2069]/u;
const visibleCharacter = /[^\p{Z}\p{Cf}\p{M}\u115F\u1160\u3164\uFFA0]/u;

export function text(min: number, max?: number) {
  return limitedText(min, max, false);
}

// For fields people write in paragraphs, such as a bio.
export function multilineText(min: number, max?: number) {
  return limitedText(min, max, true);
}

// Length counts code points, so emoji and other astral characters count once.
function limitedText(
  min: number,
  max: number | undefined,
  hasLineBreaks: boolean,
) {
  return cleanText
    .refine((value) => {
      const shown = hasLineBreaks ? value.replace(/[\n\r]/g, '') : value;
      return (
        !hiddenCharacters.test(shown) &&
        (value === '' || visibleCharacter.test(value))
      );
    })
    .superRefine((value, ctx) => {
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
