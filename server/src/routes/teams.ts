import { Router, type RequestHandler, type Response } from 'express';
import { db } from '../lib/db.js';
import { sendTeamRemovalEmail } from '../lib/email.js';
import { AppError } from '../lib/errors.js';
import { logger } from '../lib/logger.js';
import { publicTeamSelect, serializePublicTeam } from '../lib/public-team.js';
import { createRateLimiter } from '../lib/rate-limit.js';
import { requireNoBody } from '../lib/require-no-body.js';
import {
  authenticateTeamUser,
  requireTeamUser,
  type TeamUserLocals,
} from '../lib/require-team-user.js';
import { handleTeamError } from '../lib/team-errors.js';
import {
  emptyTeamInput,
  teamMemberParams,
  teamMemberWrite,
  teamPatch,
  teamParams,
  teamWrite,
} from '../schemas/teams.js';
import {
  deleteLoneLeaderTeam,
  lockLeaderTeam,
  lockTeamOrThrow,
  removeMember,
  transferLeadership,
} from '../services/team-membership.js';
import { createTeam } from '../services/team-write.js';
import { selectMentor } from './team-mentor.js';
import { updateTeam } from './team-update.js';

export const teams = Router();

const limitMemberRemovalTraffic = createRateLimiter();
const limitMemberRemovalPerUser = createRateLimiter({
  windowMs: 60 * 60 * 1000,
  limit: 20,
  keyGenerator: (_req, res) => res.locals.userId as string,
});

teams.get('/', requireNoBody, async (req, res) => {
  emptyTeamInput.parse(req.query);
  const teams = await db.$transaction(
    (tx) =>
      tx.team.findMany({
        select: publicTeamSelect,
        orderBy: { id: 'asc' },
      }),
    { isolationLevel: 'RepeatableRead' },
  );
  return res.json({ teams: teams.map(serializePublicTeam) });
});

teams.get('/:id', requireNoBody, async (req, res) => {
  const { id } = teamParams.parse(req.params);
  emptyTeamInput.parse(req.query);
  const team = await db.$transaction(
    (tx) =>
      tx.team.findUnique({
        where: { id },
        select: publicTeamSelect,
      }),
    { isolationLevel: 'RepeatableRead' },
  );
  if (!team) {
    throw new AppError(404, 'not_found', 'This team does not exist.');
  }
  return res.json({ team: serializePublicTeam(team) });
});

teams.post('/', async (req, res) => {
  res.set('Cache-Control', 'no-store');
  emptyTeamInput.parse(req.params);
  emptyTeamInput.parse(req.query);
  const leaderId = await requireTeamUser(req);
  const { name } = teamWrite.parse(req.body);

  const team = await db.$transaction((tx) =>
    createTeam(tx, { name, leaderId }),
  );
  return res.status(201).json({ team: serializePublicTeam(team) });
});

teams.patch('/:id', async (req, res) => {
  res.set('Cache-Control', 'no-store');
  const { id } = teamParams.parse(req.params);
  emptyTeamInput.parse(req.query);
  const userId = await requireTeamUser(req);
  const patch = teamPatch.parse(req.body);
  const team = await updateTeam(id, userId, patch);
  return res.json({ team: serializePublicTeam(team) });
});

const removeTeamMembership: RequestHandler = async (req, res) => {
  res.set('Cache-Control', 'no-store');
  const { id } = teamParams.parse(req.params);
  emptyTeamInput.parse(req.query);
  const userId = await requireTeamUser(req);

  await db.$transaction(async (tx) => {
    if (req.method === 'DELETE') {
      await lockLeaderTeam(tx, id, userId, 'delete the team');
      await tx.team.delete({ where: { id } });
      return;
    }
    const team = await lockTeamOrThrow(tx, id);
    if (team.leaderId === userId) {
      await deleteLoneLeaderTeam(tx, id);
    } else {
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
    }
  });
  return res.status(204).end();
};

teams.post('/:id/leave', requireNoBody, removeTeamMembership);
teams.delete('/:id', requireNoBody, removeTeamMembership);
teams.post('/:id/mentor', selectMentor);

teams.post('/:id/leader', async (req, res) => {
  res.set('Cache-Control', 'no-store');
  const { id } = teamParams.parse(req.params);
  emptyTeamInput.parse(req.query);
  const leaderId = await requireTeamUser(req);
  const { userId } = teamMemberWrite.parse(req.body);
  const team = await transferLeadership(id, leaderId, userId);
  return res.json({ team: serializePublicTeam(team) });
});

teams.delete(
  '/:id/members/:userId',
  limitMemberRemovalTraffic,
  requireNoBody,
  authenticateTeamUser,
  limitMemberRemovalPerUser,
  async (req, res: Response<unknown, TeamUserLocals>) => {
    const { id, userId } = teamMemberParams.parse(req.params);
    emptyTeamInput.parse(req.query);
    const { userId: leaderId } = res.locals;
    const { email, locale, teamName } = await removeMember(
      id,
      leaderId,
      userId,
    );

    await sendTeamRemovalEmail(email, teamName, locale).catch(() => {
      logger.warn({ teamId: id }, 'Could not send team removal email');
    });
    return res.status(204).end();
  },
);

teams.use(handleTeamError);
