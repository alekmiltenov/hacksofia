import { z } from 'zod';
import { normalizeEmail } from '../lib/auth.js';
import { id } from './fields.js';
import { profilePatch } from './profile.js';

export const adminUsersQuery = z.strictObject({});
export const adminUserParams = z.strictObject({ id });
export const adminUserPatch = profilePatch
  .extend({
    // Moderation only: admins remove a drawing but never make one.
    avatar: z.null().optional(),
    email: z
      .string()
      .transform(normalizeEmail)
      .pipe(z.email().max(254))
      .optional(),
  })
  .refine((patch) => Object.keys(patch).length > 0);
