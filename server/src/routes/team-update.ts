import type { z } from 'zod';
import { db } from '../lib/db.js';
import { AppError } from '../lib/errors.js';
import { publicTeamSelect } from '../lib/public-team.js';
import type { teamPatch } from '../schemas/teams.js';
import { lockTeamOrThrow } from '../services/team-membership.js';
import { lockTrack } from '../services/team-write.js';

export async function updateTeam(
  id: string,
  userId: string,
  patch: z.infer<typeof teamPatch>,
) {
  return db.$transaction(async (tx) => {
    // Lock the track before the team, matching the order of a track deletion.
    const track =
      typeof patch.trackId === 'string'
        ? await lockTrack(tx, patch.trackId)
        : undefined;
    const team = await lockTeamOrThrow(tx, id);
    const isMember =
      (await tx.user.count({ where: { id: userId, teamId: id } })) > 0;
    if (!isMember) {
      throw new AppError(403, 'forbidden', 'Only members can edit the team.');
    }
    const hasLeaderField =
      patch.name !== undefined ||
      patch.trackId !== undefined ||
      patch.targetSize !== undefined;
    if (team.leaderId !== userId && hasLeaderField) {
      throw new AppError(
        403,
        'forbidden',
        'Only the leader can change the team name, track or target size.',
      );
    }
    if (patch.trackId && !track) {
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
