import { z } from 'zod';
import { id } from './fields.js';

export const invitationParams = z.strictObject({ id });
export const invitationWrite = z.strictObject({ userId: id });
