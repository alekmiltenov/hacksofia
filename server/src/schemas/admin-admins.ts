import { z } from 'zod';

const id = z.string().regex(/^[A-Za-z0-9_-]+$/);

export const adminAdminsQuery = z.strictObject({});
export const adminAdminGrant = z.strictObject({ userId: id });
export const adminAdminParams = z.strictObject({ userId: id });
