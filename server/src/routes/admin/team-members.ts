import { Router, type Response } from 'express';
import { db } from '../../lib/db.js';
import { sendTeamRemovalEmail } from '../../lib/email.js';
import { logger } from '../../lib/logger.js';
import {
  publicTeamSelect,
  serializePublicTeam,
  teamSnapshot,
} from '../../lib/public-team.js';
import { requireNoBody } from '../../lib/require-no-body.js';
import { idParams, noInput } from '../../schemas/fields.js';
import { adminTeamMemberWrite, teamMemberParams } from '../../schemas/teams.js';
import { writeAdminLog } from '../../services/admin-log.js';
import {
  lockTeamOrThrow,
  removeTeamMember,
} from '../../services/team-membership.js';
import { moveTeamMember } from '../../services/team-write.js';

type AdminResponse = Response<unknown, { adminId: string }>;

export const adminTeamMembers = Router();

adminTeamMembers.post('/:id/members', async (req, res: AdminResponse) => {
  const { id } = idParams.parse(req.params);
  noInput.parse(req.query);
  const { userId, deletesTeam } = adminTeamMemberWrite.parse(req.body);
  let team;
  do {
    team = await db.$transaction(
      async (tx) => {
        const previous = await moveTeamMember(tx, id, userId, deletesTeam);
        if (!previous) return;
        if (previous.deletedTeam) {
          await writeAdminLog(tx, {
            adminId: res.locals.adminId,
            action: 'team.delete',
            targetType: 'team',
            targetId: previous.deletedTeam.id,
            before: {
              ...teamSnapshot(serializePublicTeam(previous.deletedTeam)),
              results: previous.deletedResults,
            },
            after: null,
          });
        }
        await writeAdminLog(tx, {
          adminId: res.locals.adminId,
          action: 'team.member_add',
          targetType: 'team',
          targetId: id,
          before: { userId, teamId: previous.teamId },
          after: { userId, teamId: id },
        });
        return tx.team.findUniqueOrThrow({
          where: { id },
          select: publicTeamSelect,
        });
      },
      { isolationLevel: 'ReadCommitted' },
    );
  } while (!team);
  return res.json({ team: serializePublicTeam(team) });
});

adminTeamMembers.delete(
  '/:id/members/:userId',
  requireNoBody,
  async (req, res: AdminResponse) => {
    const { id, userId } = teamMemberParams.parse(req.params);
    noInput.parse(req.query);
    const { email, locale, teamName } = await db.$transaction(async (tx) => {
      const team = await lockTeamOrThrow(tx, id);
      const member = await removeTeamMember(tx, team, userId);
      await writeAdminLog(tx, {
        adminId: res.locals.adminId,
        action: 'team.member_remove',
        targetType: 'team',
        targetId: id,
        before: { userId, teamId: id },
        after: { userId, teamId: null },
      });
      return member;
    });
    await sendTeamRemovalEmail(email, teamName, locale).catch(() => {
      logger.warn({ teamId: id }, 'Could not send team removal email');
    });
    return res.status(204).end();
  },
);
