import type { Prisma } from '../generated/prisma/client.js';
import { AppError } from '../lib/errors.js';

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
