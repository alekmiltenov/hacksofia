import { createHash } from 'node:crypto';
import { Router, type RequestHandler, type Response } from 'express';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { auth, normalizeEmail, withSignInTransaction } from '../lib/auth.js';
import { db } from '../lib/db.js';
import { AppError } from '../lib/errors.js';
import {
  getMagicLinkEmail,
  MAGIC_LINK_PREFIX,
} from '../lib/magic-link-record.js';
import { verifyTurnstile } from '../lib/turnstile.js';

const signInRequest = z.strictObject({
  email: z.string().transform(normalizeEmail).pipe(z.email().max(254)),
  turnstileToken: z.string().trim().min(1).max(2048),
});
const callbackQuery = z.strictObject({
  token: z.string().regex(/^[A-Za-z]{32}$/),
});
const emptyQuery = z.strictObject({});

type SignInLocals = Pick<z.infer<typeof signInRequest>, 'email'>;

// Several participants can share a school or hosting proxy.
const IP_REQUESTS_PER_MINUTE = 600;

const validateSignIn: RequestHandler<
  Record<string, never>,
  unknown,
  unknown,
  unknown,
  SignInLocals
> = async (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  emptyQuery.parse(req.query);
  if (!req.is('application/json')) {
    throw new AppError(400, 'validation_failed', 'The body must be JSON.');
  }
  const { email, turnstileToken } = signInRequest.parse(req.body);
  await verifyTurnstile(turnstileToken);
  res.locals.email = email;
  next();
};

const rejectRateLimited: RequestHandler = (_req, res, next) => {
  res.set({ 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' });
  next(new AppError(429, 'too_many_requests', 'Try again later.'));
};

const limitSignInTraffic = rateLimit({
  windowMs: 60 * 1000,
  limit: IP_REQUESTS_PER_MINUTE,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  handler: rejectRateLimited,
});

const limitSignIn = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 5,
  keyGenerator: (_req, res) => res.locals.email as string,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  handler: rejectRateLimited,
});

const limitVerification = rateLimit({
  windowMs: 60 * 1000,
  limit: IP_REQUESTS_PER_MINUTE,
  skip: (req) => req.method !== 'GET',
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  handler: rejectRateLimited,
});

export const emailSignIn = Router();

emailSignIn.post(
  '/auth/sign-in/magic-link',
  limitSignInTraffic,
  validateSignIn,
  limitSignIn,
  async (_req, res: Response<unknown, SignInLocals>) => {
    const { email } = res.locals;
    await withSignInTransaction(
      () =>
        auth.api.signInMagicLink({ body: { email }, headers: new Headers() }),
      email,
    );
    res.json({ success: true });
  },
);

emailSignIn.get(
  '/auth/magic-link/verify',
  limitVerification,
  async (req, res, next) => {
    // Express also dispatches HEAD to GET handlers, but a probe must not redeem a link.
    if (req.method !== 'GET') return next();
    res.set({ 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' });
    if (Number(req.get('Content-Length')) > 0 || req.get('Transfer-Encoding')) {
      throw new AppError(
        400,
        'validation_failed',
        'The callback takes no body.',
      );
    }
    const { token } = callbackQuery.parse(req.query);
    const identifier =
      MAGIC_LINK_PREFIX +
      createHash('sha256').update(token).digest('base64url');
    const pending = await db.verification.findFirst({
      where: { identifier },
      orderBy: { createdAt: 'desc' },
      select: { value: true },
    });
    const email = pending && getMagicLinkEmail(pending.value);
    if (!email) throw invalidLink();

    const result = await withSignInTransaction(
      () =>
        auth.api.magicLinkVerify({
          query: { token, callbackURL: '/' },
          headers: new Headers(),
          asResponse: true,
        }),
      email,
    );
    const location = result.headers.get('Location');
    const error = location && new URL(location).searchParams.get('error');
    if (error === 'INVALID_TOKEN') throw invalidLink();
    if (error === 'registration_closed') {
      throw new AppError(409, error, 'Registration is closed.');
    }

    const cookies = result.headers.getSetCookie();
    if (!location || error || cookies.length === 0) {
      throw new Error(
        'Magic link verification did not issue a session cookie.',
      );
    }
    res.set('Set-Cookie', cookies).redirect(303, '/');
  },
);

function invalidLink() {
  return new AppError(
    400,
    'invalid_sign_in_link',
    'The sign-in link is invalid or expired.',
  );
}
