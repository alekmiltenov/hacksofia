import { z } from 'zod';

export const emptyTeamInput = z.strictObject({});
const id = z.string().regex(/^[A-Za-z0-9_-]+$/);
export const teamParams = z.strictObject({ id });
export const teamLeaderWrite = z.strictObject({ userId: id });
export const teamMemberParams = teamParams.extend({ userId: id });
export const inviteLinkParams = z.strictObject({ token: id.max(128) });
export const teamWrite = z.strictObject({
  name: z
    .string()
    .trim()
    .refine((name) => name.isWellFormed() && !name.includes('\0'))
    .superRefine((name, ctx) => {
      const length = [...name].length;
      if (length < 3) {
        ctx.addIssue({ code: 'too_small', origin: 'string', minimum: 3 });
      }
      if (length > 40) {
        ctx.addIssue({ code: 'too_big', origin: 'string', maximum: 40 });
      }
    }),
});
