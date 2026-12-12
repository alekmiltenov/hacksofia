import type { z } from 'zod';
import { db } from '../lib/db.js';
import { AppError } from '../lib/errors.js';
import { publicTeamSelect } from '../lib/public-team.js';
import type { teamPatch } from '../schemas/teams.js';
import { lockTeam } from '../services/team-membership.js';

export async function updateTeam(
  id: string,
  userId: string,
  patch: z.infer<typeof teamPatch>,
) {
  return db.$transaction(async (tx) => {
    const team = await lockTeam(tx, id);
    if (!team) {
      throw new AppError(404, 'not_found', 'This team does not exist.');
    }
    const isMember =
      (await tx.user.count({ where: { id: userId, teamId: id } })) > 0;
    if (!isMember) {
      throw new AppError(403, 'forbidden', 'Only members can edit the team.');
    }
    if (patch.name !== undefined && team.leaderId !== userId) {
      throw new AppError(
        403,
        'forbidden',
        'Only the leader can rename the team.',
      );
    }
    return tx.team.update({
      where: { id },
      data: patch,
      select: publicTeamSelect,
    });
  });
}
