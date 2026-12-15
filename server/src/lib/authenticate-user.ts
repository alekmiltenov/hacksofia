import type { RequestHandler } from 'express';
import { getSession } from './auth.js';
import { AppError } from './errors.js';
import { requireShownAccount } from './require-shown-account.js';
import { requireSiteOrigin } from './require-site-origin.js';

type Session = NonNullable<Awaited<ReturnType<typeof getSession>>>;

export type UserLocals = {
  userId: string;
  session: Session;
};

export const authenticateUser: RequestHandler = async (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  const session = await getSession(req.headers.cookie);
  if (!session) {
    throw new AppError(401, 'not_logged_in', 'Sign in to continue.');
  }
  requireSiteOrigin(req, 'Make this change from the site origin.');
  requireShownAccount(req, session.user.id);
  res.locals.userId = session.user.id;
  res.locals.session = session;
  next();
};
