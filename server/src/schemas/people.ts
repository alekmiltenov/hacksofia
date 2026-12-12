import { z } from 'zod';

export const peopleQuery = z.strictObject({
  lookingForTeam: z.literal('true').optional(),
});

export const personQuery = z.strictObject({});

export const personParams = z.strictObject({
  id: z.string().regex(/^[A-Za-z0-9_-]+$/),
});
