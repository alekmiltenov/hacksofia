import { z } from 'zod';
import { id } from './fields.js';

export const adminAdminsQuery = z.strictObject({});
export const adminAdminGrant = z.strictObject({ userId: id });
export const adminAdminParams = z.strictObject({ userId: id });
