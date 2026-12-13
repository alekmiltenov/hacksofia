import type { Request, RequestHandler } from 'express';
import { authOrigin, getSession } from './auth.js';
import { AppError } from './errors.js';

export type TeamUserLocals = {
  userId: string;
};

export async function requireTeamUser(req: Request) {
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
  return session.user.id;
}

export const authenticateTeamUser: RequestHandler = async (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  res.locals.userId = await requireTeamUser(req);
  next();
};
