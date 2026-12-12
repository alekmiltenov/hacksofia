import { z } from 'zod';

// Recheck this prefix, record shape, and the callback hash when upgrading Better Auth from 1.7.30.
export const MAGIC_LINK_PREFIX = 'magic-link:';
const magicLinkRecord = z.strictObject({
  type: z.literal('magic-link'),
  email: z.string().trim().toLowerCase().pipe(z.email()),
  name: z.string().optional(),
});

export function getMagicLinkEmail(value: string) {
  try {
    const record = magicLinkRecord.safeParse(JSON.parse(value));
    return record.data?.email;
  } catch (error) {
    if (error instanceof SyntaxError) return undefined;
    throw error;
  }
}
