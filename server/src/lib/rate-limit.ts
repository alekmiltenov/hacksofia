import type { Request, Response } from 'express';
import { ipKeyGenerator, rateLimit, type Options } from 'express-rate-limit';
import { AppError } from './errors.js';

type RateLimiterOptions = Pick<
  Partial<Options>,
  'windowMs' | 'limit' | 'keyGenerator'
> & {
  headers?: Record<string, string>;
};

// Several participants can share a school or hosting proxy.
const DEFAULT_WINDOW_MS = 60 * 1000;
const DEFAULT_LIMIT = 600;

export function createRateLimiter({
  windowMs = DEFAULT_WINDOW_MS,
  limit = DEFAULT_LIMIT,
  keyGenerator = getVisitorIp,
  headers,
}: RateLimiterOptions = {}) {
  return rateLimit({
    windowMs,
    limit,
    keyGenerator,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    handler: (_req, res, next) => {
      res.set({ 'Cache-Control': 'no-store', ...headers });
      next(new AppError(429, 'too_many_requests', 'Try again later.'));
    },
  });
}

// Every call makes a separate counter, so one route's writes don't use up
// another's. It counts per signed-in user, so it goes after authenticateUser.
export function createUserRateLimiter() {
  return createRateLimiter({
    windowMs: 60 * 60 * 1000,
    limit: 20,
    keyGenerator: getUserId,
  });
}

// One counter for all changes a signed-in person makes, wherever they come from.
// Goes right after authenticateUser.
export const limitUserChanges = createRateLimiter({
  limit: 60,
  keyGenerator: getUserId,
});

function getUserId(_req: Request, res: Response) {
  return res.locals.userId as string;
}

// Every visitor reaches Render through Cloudflare. It puts their address in
// CF-Connecting-IP and refuses requests that bring their own. Only our own Render
// services can connect without it. Locally the connection's address counts.
export function getVisitorIp(req: Request) {
  return ipKeyGenerator(req.get('CF-Connecting-IP') ?? req.ip ?? '');
}
