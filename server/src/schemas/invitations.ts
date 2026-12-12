import { z } from 'zod';

const id = z.string().regex(/^[A-Za-z0-9_-]+$/);
export const invitationParams = z.strictObject({ id });
export const invitationWrite = z.strictObject({ userId: id });
