import { z } from 'zod';
import { httpsUrl, id, text } from './fields.js';

export const emptyTeamInput = z.strictObject({});
export const teamParams = z.strictObject({ id });
export const teamMemberWrite = z.strictObject({ userId: id });
export const teamMentorWrite = z.strictObject({ mentorId: id });
export const teamMemberParams = teamParams.extend({ userId: id });
export const inviteLinkParams = z.strictObject({ token: id.max(128) });
export const teamWrite = z.strictObject({ name: text(3, 40) });
export const adminTeamWrite = teamWrite.extend({ leaderId: id });

const githubRepoUrl =
  /^https:\/\/github\.com\/(?=[^/]{1,39}\/)[a-z\d]+(?:-[a-z\d]+)*\/(?!\.{1,2}$)[\w.-]{1,100}$/i;

// Omitted keeps a value; null clears it.
export const teamPatch = z
  .strictObject({
    name: teamWrite.shape.name,
    trackId: id.nullable(),
    projectTitle: text(1, 80).nullable(),
    projectDescription: text(1, 2000).nullable(),
    repoUrl: z.string().trim().regex(githubRepoUrl).nullable(),
    websiteUrl: httpsUrl.nullable(),
  })
  .partial()
  .refine((patch) => Object.keys(patch).length > 0);

export const adminTeamPatch = teamPatch.safeExtend({
  leaderId: id.optional(),
  mentorId: id.nullable().optional(),
});
