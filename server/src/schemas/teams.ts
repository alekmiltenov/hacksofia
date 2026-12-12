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

const projectText = z
  .string()
  .trim()
  .refine((text) => text.isWellFormed() && !text.includes('\0'));
const githubRepoUrl =
  /^https:\/\/github\.com\/(?=[^/]{1,39}\/)[a-z\d]+(?:-[a-z\d]+)*\/(?!\.{1,2}$)[\w.-]{1,100}$/i;

// Omitted keeps a value; null clears it.
export const teamPatch = z
  .strictObject({
    name: teamWrite.shape.name,
    projectTitle: projectText.min(1).max(80).nullable(),
    projectDescription: projectText.min(1).max(2000).nullable(),
    repoUrl: z.string().trim().regex(githubRepoUrl).nullable(),
    websiteUrl: z
      .string()
      .trim()
      .regex(/^https:\/\//i)
      .pipe(z.url({ protocol: /^https$/ }))
      .nullable(),
  })
  .partial()
  .refine((patch) => Object.keys(patch).length > 0);
