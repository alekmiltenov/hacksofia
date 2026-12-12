import { z } from 'zod';

export const teamQuery = z.strictObject({});
export const teamParams = z.strictObject({
  id: z.string().regex(/^[A-Za-z0-9_-]+$/),
});
