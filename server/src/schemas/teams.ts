import { z } from 'zod';

export const emptyTeamInput = z.strictObject({});
const id = z.string().regex(/^[A-Za-z0-9_-]+$/);
export const teamParams = z.strictObject({ id });
export const teamMemberWrite = z.strictObject({ userId: id });
export const teamMentorWrite = z.strictObject({ mentorId: id });
export const teamMemberParams = teamParams.extend({ userId: id });
export const inviteLinkParams = z.strictObject({ token: id.max(128) });
export const teamWrite = z.strictObject({ name: textBetween(3, 40) });
export const adminTeamWrite = teamWrite.extend({ leaderId: id });

const githubRepoUrl =
  /^https:\/\/github\.com\/(?=[^/]{1,39}\/)[a-z\d]+(?:-[a-z\d]+)*\/(?!\.{1,2}$)[\w.-]{1,100}$/i;

// Omitted keeps a value; null clears it.
export const teamPatch = z
  .strictObject({
    name: teamWrite.shape.name,
    trackId: id.nullable(),
    projectTitle: textBetween(1, 80).nullable(),
    projectDescription: textBetween(1, 2000).nullable(),
    repoUrl: z.string().trim().regex(githubRepoUrl).nullable(),
    websiteUrl: cleanText()
      .regex(/^https:\/\//i)
      .pipe(z.url({ protocol: /^https$/ }))
      .nullable(),
  })
  .partial()
  .refine((patch) => Object.keys(patch).length > 0);

export const adminTeamPatch = teamPatch.safeExtend({
  leaderId: id.optional(),
  mentorId: id.nullable().optional(),
});

function cleanText() {
  return z
    .string()
    .trim()
    .refine((text) => text.isWellFormed() && !text.includes('\0'));
}

// Length counts code points, so emoji and other astral characters count once.
function textBetween(min: number, max: number) {
  return cleanText().superRefine((text, ctx) => {
    const length = [...text].length;
    if (length < min) {
      ctx.addIssue({ code: 'too_small', origin: 'string', minimum: min });
    }
    if (length > max) {
      ctx.addIssue({ code: 'too_big', origin: 'string', maximum: max });
    }
  });
}
