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
    // Lock the track before the team, matching the order of a track deletion.
    const track =
      typeof patch.trackId === 'string'
        ? await tx.$queryRaw<
            { id: string }[]
          >`SELECT id FROM "Track" WHERE id = ${patch.trackId} FOR KEY SHARE`
        : undefined;
    const team = await lockTeam(tx, id);
    if (!team) {
      throw new AppError(404, 'not_found', 'This team does not exist.');
    }
    const isMember =
      (await tx.user.count({ where: { id: userId, teamId: id } })) > 0;
    if (!isMember) {
      throw new AppError(403, 'forbidden', 'Only members can edit the team.');
    }
    if (
      team.leaderId !== userId &&
      (patch.name !== undefined || patch.trackId !== undefined)
    ) {
      throw new AppError(
        403,
        'forbidden',
        patch.name !== undefined
          ? 'Only the leader can rename the team.'
          : 'Only the leader can change the team track.',
      );
    }
    if (track?.length === 0) {
      throw new AppError(
        400,
        'validation_failed',
        'The track does not exist.',
        {
          trackId: 'invalid',
        },
      );
    }
    return tx.team.update({
      where: { id },
      data: patch,
      select: publicTeamSelect,
    });
  });
}
