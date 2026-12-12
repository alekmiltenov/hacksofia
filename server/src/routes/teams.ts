import { Router, type ErrorRequestHandler } from 'express';
import { db } from '../lib/db.js';
import { AppError } from '../lib/errors.js';
import { publicTeamSelect, serializePublicTeam } from '../lib/public-team.js';
import { requireNoBody } from '../lib/require-no-body.js';
import { teamParams, teamQuery } from '../schemas/teams.js';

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
