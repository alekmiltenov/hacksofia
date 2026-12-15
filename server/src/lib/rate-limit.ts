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

// Everyone reaches Render through Cloudflare. It puts the visitor's address in
// CF-Connecting-IP and refuses requests that bring their own. Locally there is
// no such header, so the connection's address counts.
function getVisitorIp(req: Request) {
  return ipKeyGenerator(req.get('CF-Connecting-IP') ?? req.ip ?? '');
}
