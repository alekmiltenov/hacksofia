import { z } from 'zod';

export const peopleQuery = z.strictObject({
  lookingForTeam: z.literal('true').optional(),
});
