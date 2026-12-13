import type { ErrorRequestHandler } from 'express';
import { z } from 'zod';
import { Prisma } from '../generated/prisma/client.js';
import { AppError } from './errors.js';

const nameConflict = z.object({
  driverAdapterError: z.object({
    cause: z.object({
      constraint: z.object({ index: z.literal('Team_name_ci_key') }),
    }),
  }),
});

export const handleTeamError: ErrorRequestHandler = (
  error: unknown,
  req,
  _res,
  next,
) => {
  if (error instanceof URIError && 'status' in error && error.status === 400) {
    if (req.path.split('/')[2]?.toLowerCase() === 'members') {
      return next(
        new AppError(
          400,
          'validation_failed',
          'A path parameter cannot be decoded.',
        ),
      );
    }
    return next(
      new AppError(400, 'validation_failed', 'The team ID is invalid.', {
        id: 'invalid',
      }),
    );
  }
  if (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === 'P2002' &&
    nameConflict.safeParse(error.meta).success
  ) {
    return next(
      new AppError(409, 'team_name_taken', 'This team name is already in use.'),
    );
  }
  return next(error);
};
