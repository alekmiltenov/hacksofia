import { Router, type Response } from 'express';
import { db } from '../../lib/db.js';
import { sendTeamRemovalEmail } from '../../lib/email.js';
import { AppError } from '../../lib/errors.js';
import { logger } from '../../lib/logger.js';
import {
  publicTeamSelect,
  serializePublicTeam,
} from '../../lib/public-team.js';
import { requireNoBody } from '../../lib/require-no-body.js';
import { handleTeamError } from '../../lib/team-errors.js';
import {
  adminTeamPatch,
  adminTeamWrite,
  emptyTeamInput,
  teamMemberParams,
  teamMemberWrite,
  teamParams,
} from '../../schemas/teams.js';
import { writeAdminLog } from '../../services/admin-log.js';
import { lockMentor } from '../../services/mentor-lock.js';
import {
  lockTeamOrThrow,
  removeTeamMember,
} from '../../services/team-membership.js';
import { requireMentorSpot } from '../../services/team-mentor.js';
import {
  createTeam,
  deleteTeam,
  lockTrack,
  moveTeamMember,
} from '../../services/team-write.js';

type AdminResponse = Response<unknown, { adminId: string }>;

export const adminTeams = Router();

adminTeams.post('/', async (req, res: AdminResponse) => {
  emptyTeamInput.parse(req.params);
  emptyTeamInput.parse(req.query);
  const { name, leaderId } = adminTeamWrite.parse(req.body);
  const team = await db.$transaction(async (tx) => {
    const team = serializePublicTeam(
      await createTeam(tx, { name, leaderId, isAdmin: true }),
    );
    await writeAdminLog(tx, {
      adminId: res.locals.adminId,
      action: 'team.create',
      targetType: 'team',
      targetId: team.id,
      before: null,
      after: teamSnapshot(team),
    });
    return team;
  });
  return res.status(201).json({ team });
});

adminTeams.patch('/:id', async (req, res: AdminResponse) => {
  const { id } = teamParams.parse(req.params);
  emptyTeamInput.parse(req.query);
  const patch = adminTeamPatch.parse(req.body);
  const team = await db.$transaction(
    async (tx) => {
      // Lock the track and mentor before the team to match their deletion order.
      const track = patch.trackId
        ? await lockTrack(tx, patch.trackId)
        : undefined;
      const mentor = patch.mentorId
        ? await lockMentor(tx, patch.mentorId)
        : undefined;
      const current = await lockTeamOrThrow(tx, id);
      if (patch.trackId && !track) {
        throw new AppError(404, 'not_found', 'This track does not exist.');
      }
      if (patch.mentorId && patch.mentorId !== current.mentorId) {
        await requireMentorSpot(tx, patch.mentorId, mentor);
      }
      if (patch.leaderId) {
        const leader = await tx.user.findUnique({
          where: { id: patch.leaderId },
          select: { teamId: true },
        });
        if (!leader) {
          throw new AppError(404, 'not_found', 'This user does not exist.');
        }
        if (leader.teamId !== id) {
          throw new AppError(
            400,
            'validation_failed',
            'Choose a team member.',
            {
              leaderId: 'invalid',
            },
          );
        }
      }
      const before = await tx.team.findUniqueOrThrow({
        where: { id },
        select: publicTeamSelect,
      });
      const team = serializePublicTeam(
        await tx.team.update({
          where: { id },
          data: patch,
          select: publicTeamSelect,
        }),
      );
      await writeAdminLog(tx, {
        adminId: res.locals.adminId,
        action: 'team.update',
        targetType: 'team',
        targetId: id,
        before: teamSnapshot(serializePublicTeam(before)),
        after: teamSnapshot(team),
      });
      return team;
    },
    { isolationLevel: 'ReadCommitted' },
  );
  return res.json({ team });
});

adminTeams.delete('/:id', requireNoBody, async (req, res: AdminResponse) => {
  const { id } = teamParams.parse(req.params);
  emptyTeamInput.parse(req.query);
  await db.$transaction(async (tx) => {
    const team = await deleteTeam(tx, id);
    await writeAdminLog(tx, {
      adminId: res.locals.adminId,
      action: 'team.delete',
      targetType: 'team',
      targetId: id,
      before: teamSnapshot(serializePublicTeam(team)),
      after: null,
    });
  });
  return res.status(204).end();
});

adminTeams.post('/:id/members', async (req, res: AdminResponse) => {
  const { id } = teamParams.parse(req.params);
  emptyTeamInput.parse(req.query);
  const { userId } = teamMemberWrite.parse(req.body);
  let team;
  do {
    team = await db.$transaction(
      async (tx) => {
        const previous = await moveTeamMember(tx, id, userId);
        if (!previous) return;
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

adminTeams.delete(
  '/:id/members/:userId',
  requireNoBody,
  async (req, res: AdminResponse) => {
    const { id, userId } = teamMemberParams.parse(req.params);
    emptyTeamInput.parse(req.query);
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

adminTeams.use(handleTeamError);

function teamSnapshot(team: ReturnType<typeof serializePublicTeam>) {
  return {
    id: team.id,
    name: team.name,
    leaderId: team.leaderId,
    memberIds: team.members.map(({ id }) => id),
    trackId: team.track?.id ?? null,
    mentorId: team.mentor?.id ?? null,
    project: team.project,
  };
}
