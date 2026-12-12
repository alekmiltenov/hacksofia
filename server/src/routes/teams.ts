import { Router, type ErrorRequestHandler, type RequestHandler } from 'express';
import { authOrigin, getSession } from '../lib/auth.js';
import { db } from '../lib/db.js';
import { AppError } from '../lib/errors.js';
import { publicTeamSelect, serializePublicTeam } from '../lib/public-team.js';
import { requireNoBody } from '../lib/require-no-body.js';
import { teamParams, teamQuery } from '../schemas/teams.js';
import { deleteLoneLeaderTeam, lockTeam } from '../services/team-membership.js';

export const teams = Router();

teams.get('/', requireNoBody, async (req, res) => {
  teamQuery.parse(req.query);
  const teams = await db.team.findMany({
    select: publicTeamSelect,
    orderBy: { id: 'asc' },
  });
  return res.json({ teams: teams.map(serializePublicTeam) });
});

teams.get('/:id', requireNoBody, async (req, res) => {
  const { id } = teamParams.parse(req.params);
  teamQuery.parse(req.query);
  const team = await db.team.findUnique({
    where: { id },
    select: publicTeamSelect,
  });
  if (!team) {
    throw new AppError(404, 'not_found', 'This team does not exist.');
  }
  return res.json({ team: serializePublicTeam(team) });
});

const removeTeamMembership: RequestHandler = async (req, res) => {
  res.set('Cache-Control', 'no-store');
  const { id } = teamParams.parse(req.params);
  teamQuery.parse(req.query);
  const session = await getSession(req.headers.cookie);
  if (!session) {
    throw new AppError(401, 'not_logged_in', 'Sign in to manage your team.');
  }
  if (req.get('Origin') !== authOrigin) {
    throw new AppError(
      403,
      'forbidden',
      'Manage your team from the site origin.',
    );
  }

  await db.$transaction(async (tx) => {
    const team = await lockTeam(tx, id);
    if (!team) {
      throw new AppError(404, 'not_found', 'This team does not exist.');
    }
    const userId = session.user.id;
    if (req.method === 'DELETE') {
      if (team.leaderId !== userId) {
        throw new AppError(
          403,
          'forbidden',
          'Only the leader can delete the team.',
        );
      }
      await tx.team.delete({ where: { id } });
    } else if (team.leaderId === userId) {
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

const handleInvalidPath: ErrorRequestHandler = (
  error: unknown,
  _req,
  _res,
  next,
) => {
  if (error instanceof URIError && 'status' in error && error.status === 400) {
    return next(
      new AppError(400, 'validation_failed', 'The team ID is invalid.', {
        id: 'invalid',
      }),
    );
  }
  return next(error);
};

teams.use(handleInvalidPath);
