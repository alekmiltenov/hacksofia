import type { Request } from 'express';
import { ipKeyGenerator, rateLimit, type Options } from 'express-rate-limit';
import { AppError } from './errors.js';

type RateLimiterOptions = Pick<
  Partial<Options>,
  'windowMs' | 'limit' | 'keyGenerator' | 'skip'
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
  skip,
  headers,
}: RateLimiterOptions = {}) {
  return rateLimit({
    windowMs,
    limit,
    keyGenerator,
    ...(skip && { skip }),
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    handler: (_req, res, next) => {
      res.set({ 'Cache-Control': 'no-store', ...headers });
      next(new AppError(429, 'too_many_requests', 'Try again later.'));
    },
  });
}

// Every call makes a separate counter, so one route's writes don't use up
// another's. It counts per signed-in user, so it goes after authenticateTeamUser.
export function createUserRateLimiter() {
  return createRateLimiter({
    windowMs: 60 * 60 * 1000,
    limit: 20,
    keyGenerator: (_req, res) => res.locals.userId as string,
  });
}

// Every visitor reaches Render through Cloudflare. It puts their address in
// CF-Connecting-IP and refuses requests that bring their own. Only our own Render
// services can connect without it. Locally the connection's address counts.
function getVisitorIp(req: Request) {
  return ipKeyGenerator(req.get('CF-Connecting-IP') ?? req.ip ?? '');
}
