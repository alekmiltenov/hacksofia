import { z } from 'zod';
import { normalizeEmail } from '../lib/auth.js';
import { profilePatch } from './profile.js';

export const adminUsersQuery = z.strictObject({});
export const adminUserParams = z.strictObject({
  id: z.string().regex(/^[A-Za-z0-9_-]+$/),
});
export const adminUserPatch = profilePatch
  .extend({
    email: z
      .string()
      .transform(normalizeEmail)
      .pipe(z.email().max(254))
      .optional(),
  })
  .refine((patch) => Object.keys(patch).length > 0);
