import { Router, type Response } from 'express';
import { db } from '../../lib/db.js';
import { AppError } from '../../lib/errors.js';
import {
  publicTeamSelect,
  serializePublicTeam,
  teamSnapshot,
} from '../../lib/public-team.js';
import { requireNoBody } from '../../lib/require-no-body.js';
import { handleTeamError } from '../../lib/team-errors.js';
import {
  adminTeamPatch,
  adminTeamWrite,
  emptyTeamInput,
  teamParams,
} from '../../schemas/teams.js';
import { writeAdminLog } from '../../services/admin-log.js';
import { lockMentor } from '../../services/mentor-lock.js';
import { lockTeamOrThrow } from '../../services/team-membership.js';
import { requireMentorSpot } from '../../services/team-mentor.js';
import {
  createTeam,
  deleteTeam,
  lockTrack,
} from '../../services/team-write.js';

type AdminResponse = Response<unknown, { adminId: string }>;

export const adminTeams = Router();

// The public list leaves out a hidden mentor; admins see every team's mentor.
adminTeams.get('/', requireNoBody, async (req, res) => {
  emptyTeamInput.parse(req.query);
  const teams = await db.team.findMany({
    select: publicTeamSelect,
    orderBy: { id: 'asc' },
  });
  return res.json({ teams: teams.map(serializePublicTeam) });
});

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

adminTeams.use(handleTeamError);
