import { z } from 'zod';
import { httpsUrl, id, multilineText, text } from './fields.js';

export const emptyTeamInput = z.strictObject({});
export const teamParams = z.strictObject({ id });
export const teamMemberWrite = z.strictObject({ userId: id });
// `deletesTeam` confirms that moving a lone leader deletes their old team
export const adminTeamMemberWrite = teamMemberWrite.extend({
  deletesTeam: z.literal(true).optional(),
});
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
    projectDescription: multilineText(1, 2000).nullable(),
    repoUrl: z.string().trim().regex(githubRepoUrl).nullable(),
    websiteUrl: httpsUrl.nullable(),
    stack: uniqueTextList(10, 30),
    openRoles: uniqueTextList(5, 40),
    // Up to 5, the team cap.
    targetSize: z.number().int().min(2).max(5).nullable(),
  })
  .partial()
  .refine((patch) => Object.keys(patch).length > 0);

export const adminTeamPatch = teamPatch.safeExtend({
  leaderId: id.optional(),
  mentorId: id.nullable().optional(),
});

function uniqueTextList(maxItems: number, maxLength: number) {
  return z
    .array(text(1, maxLength))
    .max(maxItems)
    .refine((items) => {
      const keys = items.map(foldCase);
      return new Set(keys).size === keys.length;
    });
}

// Default Unicode case folding: σ/ς and ß/ẞ/SS match, İ and i don't.
// Dotless ı is left alone because uppercasing would merge it with i.
function foldCase(value: string) {
  return value
    .split('ı')
    .map((part) => part.toLowerCase().toUpperCase())
    .join('ı');
}
