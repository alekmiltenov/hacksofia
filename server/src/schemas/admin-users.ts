import { z } from 'zod';
import { normalizeEmail } from '../lib/roles.js';
import { profileFields } from './profile.js';

export const adminUserPatch = profileFields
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
