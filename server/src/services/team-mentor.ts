import type { Prisma } from '../generated/prisma/client.js';
import { AppError } from '../lib/errors.js';

export async function lockMentor(
  tx: Prisma.TransactionClient,
  mentorId: string,
  onlyVisible: boolean,
) {
  // Lock the mentor before the team, matching the order of a mentor deletion.
  const [mentor] = await tx.$queryRaw<{ maxTeams: number }[]>`
    SELECT "maxTeams" FROM "Mentor"
    WHERE id = ${mentorId} AND ("isVisible" OR ${!onlyVisible}) FOR UPDATE`;
  return mentor;
}

export async function requireMentorSpot(
  tx: Prisma.TransactionClient,
  mentorId: string,
  mentor: { maxTeams: number } | undefined,
) {
  if (!mentor) {
    throw new AppError(404, 'not_found', 'This mentor does not exist.');
  }
  if ((await tx.team.count({ where: { mentorId } })) >= mentor.maxTeams) {
    throw new AppError(409, 'mentor_full', 'This mentor has no free spots.');
  }
}
