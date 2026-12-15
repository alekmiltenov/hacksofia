import { Router, type Response } from 'express';
import { db } from '../lib/db.js';
import { sendTeamRemovalEmail } from '../lib/email.js';
import { authenticateUser, type UserLocals } from '../lib/authenticate-user.js';
import { AppError } from '../lib/errors.js';
import { serializePublicTeam, visitorTeamSelect } from '../lib/public-team.js';
import { limitUserChanges, createUserRateLimiter } from '../lib/rate-limit.js';
import { requireNoBody } from '../lib/require-no-body.js';
import { handleTeamError } from '../lib/team-errors.js';
import { idParams, noInput, userIdInput } from '../schemas/fields.js';
import { teamMemberParams, teamPatch, teamWrite } from '../schemas/teams.js';
import {
  deleteLoneLeaderTeam,
  lockLeaderTeam,
  lockTeamOrThrow,
  removeMember,
  requireTeamlessUser,
  transferLeadership,
} from '../services/team-membership.js';
import { createTeam } from '../services/team-write.js';
import { selectMentor } from './team-mentor.js';
import { updateTeam } from './team-update.js';

export const teams = Router();

const limitMemberRemovalPerUser = createUserRateLimiter();

teams.get('/', requireNoBody, async (req, res) => {
  noInput.parse(req.query);
  const teams = await db.$transaction(
    (tx) =>
      tx.team.findMany({
        // For the whole list, a join costs the database more than separate statements.
        relationLoadStrategy: 'query',
        select: visitorTeamSelect,
        orderBy: { id: 'asc' },
      }),
    { isolationLevel: 'RepeatableRead' },
  );
  return res.json({ teams: teams.map(serializePublicTeam) });
});

teams.get('/:id', requireNoBody, async (req, res) => {
  const { id } = idParams.parse(req.params);
  noInput.parse(req.query);
  const team = await db.$transaction(
    (tx) =>
      tx.team.findUnique({
        where: { id },
        select: visitorTeamSelect,
      }),
    { isolationLevel: 'RepeatableRead' },
  );
  if (!team) {
    throw new AppError(404, 'not_found', 'This team does not exist.');
  }
  return res.json({ team: serializePublicTeam(team) });
});

teams.post(
  '/',
  authenticateUser,
  limitUserChanges,
  async (req, res: Response<unknown, UserLocals>) => {
    noInput.parse(req.query);
    const { userId: leaderId } = res.locals;
    const { name } = teamWrite.parse(req.body);

    const team = await db.$transaction(async (tx) => {
      await requireTeamlessUser(tx, leaderId);
      return createTeam(tx, { name, leaderId });
    });
    return res.status(201).json({ team: serializePublicTeam(team) });
  },
);

teams.patch(
  '/:id',
  authenticateUser,
  limitUserChanges,
  async (req, res: Response<unknown, UserLocals>) => {
    const { id } = idParams.parse(req.params);
    noInput.parse(req.query);
    const { userId } = res.locals;
    const patch = teamPatch.parse(req.body);
    const team = await updateTeam(id, userId, patch);
    return res.json({ team: serializePublicTeam(team) });
  },
);

teams.post(
  '/:id/leave',
  authenticateUser,
  limitUserChanges,
  requireNoBody,
  async (req, res: Response<unknown, UserLocals>) => {
    const { id } = idParams.parse(req.params);
    noInput.parse(req.query);
    const { userId } = res.locals;

    await db.$transaction(async (tx) => {
      const team = await lockTeamOrThrow(tx, id);
      if (team.leaderId === userId) {
        await deleteLoneLeaderTeam(tx, id);
        return;
      }
      const { count } = await tx.user.updateMany({
        where: { id: userId, teamId: id },
        data: { teamId: null },
      });
      if (count === 0) {
        throw new AppError(
          403,
          'forbidden',
          'Only members can leave the team.',
        );
      }
    });
    return res.status(204).end();
  },
);

teams.delete(
  '/:id',
  authenticateUser,
  limitUserChanges,
  requireNoBody,
  async (req, res: Response<unknown, UserLocals>) => {
    const { id } = idParams.parse(req.params);
    noInput.parse(req.query);
    const { userId } = res.locals;

    await db.$transaction(async (tx) => {
      await lockLeaderTeam(tx, id, userId, 'delete the team');
      await tx.team.delete({ where: { id } });
    });
    return res.status(204).end();
  },
);
teams.post('/:id/mentor', authenticateUser, limitUserChanges, selectMentor);

teams.post(
  '/:id/leader',
  authenticateUser,
  limitUserChanges,
  async (req, res: Response<unknown, UserLocals>) => {
    const { id } = idParams.parse(req.params);
    noInput.parse(req.query);
    const { userId: leaderId } = res.locals;
    const { userId } = userIdInput.parse(req.body);
    const team = await transferLeadership(id, leaderId, userId);
    return res.json({ team: serializePublicTeam(team) });
  },
);

teams.delete(
  '/:id/members/:userId',
  authenticateUser,
  limitUserChanges,
  limitMemberRemovalPerUser,
  requireNoBody,
  async (req, res: Response<unknown, UserLocals>) => {
    const { id, userId } = teamMemberParams.parse(req.params);
    noInput.parse(req.query);
    const { userId: leaderId } = res.locals;
    const { email, locale, teamName } = await removeMember(
      id,
      leaderId,
      userId,
    );

    await sendTeamRemovalEmail(email, teamName, locale);
    return res.status(204).end();
  },
);

teams.use(handleTeamError);
