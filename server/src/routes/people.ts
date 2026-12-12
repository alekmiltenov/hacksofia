import { Router, type ErrorRequestHandler, type RequestHandler } from 'express';
import { db } from '../lib/db.js';
import { AppError } from '../lib/errors.js';
import {
  publicProfileSelect,
  serializePublicProfile,
} from '../lib/public-profile.js';
import { peopleQuery, personParams, personQuery } from '../schemas/people.js';

export const people = Router();

const requireNoBody: RequestHandler = (req, _res, next) => {
  if (
    req.body !== undefined ||
    Number(req.get('Content-Length')) > 0 ||
    req.get('Transfer-Encoding')
  ) {
    throw new AppError(400, 'validation_failed', 'Send no request body.');
  }
  next();
};

people.get('/', requireNoBody, async (req, res) => {
  const { lookingForTeam } = peopleQuery.parse(req.query);
  const users = await db.user.findMany({
    where: lookingForTeam === 'true' ? { teamId: null } : {},
    select: publicProfileSelect,
    orderBy: { id: 'asc' },
  });
  return res.json({ people: users.map(serializePublicProfile) });
});

people.get('/:id', requireNoBody, async (req, res) => {
  const { id } = personParams.parse(req.params);
  personQuery.parse(req.query);
  const user = await db.user.findUnique({
    where: { id },
    select: publicProfileSelect,
  });
  if (!user) {
    throw new AppError(404, 'not_found', 'This profile does not exist.');
  }
  return res.json({ person: serializePublicProfile(user) });
});

const handleInvalidPath: ErrorRequestHandler = (
  error: unknown,
  _req,
  _res,
  next,
) => {
  if (error instanceof URIError && 'status' in error && error.status === 400) {
    return next(
      new AppError(400, 'validation_failed', 'The profile ID is invalid.', {
        id: 'invalid',
      }),
    );
  }
  return next(error);
};

people.use(handleInvalidPath);
