import type { RequestHandler } from 'express';
import { db } from '../lib/db.js';
import { AppError } from '../lib/errors.js';
import { publicTeamSelect, serializePublicTeam } from '../lib/public-team.js';
import { requireTeamUser } from '../lib/require-team-user.js';
import {
  emptyTeamInput,
  teamMentorWrite,
  teamParams,
} from '../schemas/teams.js';
import { lockLeaderTeam } from '../services/team-membership.js';
import { lockMentor, requireMentorSpot } from '../services/team-mentor.js';

export const selectMentor: RequestHandler = async (req, res) => {
  res.set('Cache-Control', 'no-store');
  const { id } = teamParams.parse(req.params);
  emptyTeamInput.parse(req.query);
  const leaderId = await requireTeamUser(req);
  const { mentorId } = teamMentorWrite.parse(req.body);

  const team = await db.$transaction(
    async (tx) => {
      const mentor = await lockMentor(tx, mentorId, true);
      const team = await lockLeaderTeam(tx, id, leaderId, 'pick a mentor');
      const settings = await tx.settings.findUnique({
        where: { id: 1 },
        select: { mentorSelectionOpensAt: true },
      });
      const opensAt = settings?.mentorSelectionOpensAt;
      if (!opensAt || opensAt.getTime() > Date.now()) {
        throw new AppError(
          409,
          'mentor_selection_closed',
          'Mentor selection is closed.',
        );
      }
      if (team.mentorId !== null) {
        throw new AppError(
          409,
          'mentor_already_chosen',
          'This team already has a mentor.',
        );
      }
      await requireMentorSpot(tx, mentorId, mentor);
      return tx.team.update({
        where: { id },
        data: { mentorId },
        select: publicTeamSelect,
      });
    },
    { isolationLevel: 'ReadCommitted' },
  );
  return res.json({ team: serializePublicTeam(team) });
};
