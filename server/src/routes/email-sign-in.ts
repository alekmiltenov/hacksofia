import { createHash } from 'node:crypto';
import { Router, type RequestHandler, type Response } from 'express';
import { z } from 'zod';
import { auth, normalizeEmail, withSignInTransaction } from '../lib/auth.js';
import { db } from '../lib/db.js';
import { AppError } from '../lib/errors.js';
import {
  getMagicLinkEmail,
  MAGIC_LINK_PREFIX,
} from '../lib/magic-link-record.js';
import { createRateLimiter } from '../lib/rate-limit.js';
import { requireNoBody } from '../lib/require-no-body.js';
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

const callbackHeaders = {
  'Cache-Control': 'no-store',
  'Referrer-Policy': 'no-referrer',
};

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

const limitSignInTraffic = createRateLimiter({ headers: callbackHeaders });
const limitSignIn = createRateLimiter({
  windowMs: 60 * 60 * 1000,
  limit: 5,
  keyGenerator: (_req, res) => getEmailRateLimitKey(res.locals.email as string),
  headers: callbackHeaders,
});
const limitVerification = createRateLimiter({
  skip: (req) => req.method !== 'GET',
  headers: callbackHeaders,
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
  (req, res, next) => {
    // Express also dispatches HEAD to GET handlers, but a probe must not redeem a link.
    if (req.method !== 'GET') return next('route');
    res.set(callbackHeaders);
    next();
  },
  requireNoBody,
  async (req, res) => {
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

function getEmailRateLimitKey(email: string) {
  const atIndex = email.lastIndexOf('@');
  if (atIndex <= 0) return email;
  let local = email.slice(0, atIndex).split('+', 1)[0];
  let domain = email.slice(atIndex + 1);
  if (domain === 'gmail.com' || domain === 'googlemail.com') {
    local = local.replaceAll('.', '');
    domain = 'gmail.com';
  }
  return `${local}@${domain}`;
}
