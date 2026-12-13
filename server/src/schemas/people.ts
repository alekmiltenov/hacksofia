import { z } from 'zod';
import { id } from './fields.js';

export const peopleQuery = z.strictObject({
  lookingForTeam: z.literal('true').optional(),
});

export const personQuery = z.strictObject({});

export const personParams = z.strictObject({ id });
