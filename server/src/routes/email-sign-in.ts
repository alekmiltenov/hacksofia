import { createHash } from 'node:crypto';
import { Router, type RequestHandler, type Response } from 'express';
import { z } from 'zod';
import { auth, withSignInTransaction } from '../lib/auth.js';
import { normalizeEmail } from '../lib/roles.js';
import { db } from '../lib/db.js';
import { AppError } from '../lib/errors.js';
import {
  getMagicLinkEmail,
  MAGIC_LINK_PREFIX,
} from '../lib/magic-link-record.js';
import { logger } from '../lib/logger.js';
import { createRateLimiter } from '../lib/rate-limit.js';
import { requireNoBody } from '../lib/require-no-body.js';
import { requireSiteOrigin } from '../lib/require-site-origin.js';
import { noInput } from '../schemas/fields.js';
import { locale } from '../schemas/profile.js';
import { verifyTurnstile } from '../lib/turnstile.js';

const signInRequest = z.strictObject({
  email: z.string().transform(normalizeEmail).pipe(z.email().max(254)),
  turnstileToken: z.string().trim().min(1).max(2048),
  locale,
});
const linkToken = z.strictObject({
  token: z.string().regex(/^[A-Za-z]{32}$/),
});

type SignInLocals = Pick<z.infer<typeof signInRequest>, 'email' | 'locale'>;

const callbackHeaders = {
  'Cache-Control': 'no-store',
  'Referrer-Policy': 'no-referrer',
};

const setCallbackHeaders: RequestHandler = (_req, res, next) => {
  res.set(callbackHeaders);
  next();
};

const validateSignIn: RequestHandler<
  Record<string, never>,
  unknown,
  unknown,
  unknown,
  SignInLocals
> = async (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  noInput.parse(req.query);
  const { email, turnstileToken, locale } = signInRequest.parse(req.body);
  await verifyTurnstile(turnstileToken);
  res.locals.email = email;
  res.locals.locale = locale;
  next();
};

const limitSignInTraffic = createRateLimiter({ headers: callbackHeaders });
const limitSignIn = createRateLimiter({
  windowMs: 60 * 60 * 1000,
  limit: 5,
  keyGenerator: (_req, res) => getEmailRateLimitKey(res.locals.email as string),
  headers: callbackHeaders,
});
const limitVerification = createRateLimiter({ headers: callbackHeaders });
const limitLinkInfo = createRateLimiter({ headers: callbackHeaders });

export const emailSignIn = Router();

emailSignIn.post(
  '/auth/sign-in/magic-link',
  limitSignInTraffic,
  validateSignIn,
  limitSignIn,
  async (_req, res: Response<unknown, SignInLocals>) => {
    const { email, locale } = res.locals;
    const settings = await db.settings.findUnique({ where: { id: 1 } });
    const isSignUpOpen = settings?.signUpsOpen ?? true;
    // New people can't sign up while an admin keeps sign-ups off.
    if (!isSignUpOpen && !(await db.user.findUnique({ where: { email } }))) {
      await db.waitingEmail.upsert({
        where: { email },
        create: { email, locale },
        update: { locale },
      });
      return res.json({ success: true });
    }
    const sending = withSignInTransaction(
      () =>
        auth.api.signInMagicLink({
          body: { email, metadata: { locale } },
          headers: new Headers(),
        }),
      email,
    );
    if (isSignUpOpen) {
      await sending;
    } else {
      // A slower or failed answer would tell that this address has an account.
      sending.catch((err: unknown) => {
        logger.error({ err }, 'Could not send a sign-in link');
      });
    }
    return res.json({ success: true });
  },
);

emailSignIn.post(
  '/auth/magic-link/verify',
  limitVerification,
  setCallbackHeaders,
  async (req, res) => {
    noInput.parse(req.query);
    const { token } = linkToken.parse(req.body);
    // Stops another site from signing a visitor into the attacker's account.
    requireSiteOrigin(req, 'Confirm sign-in on the site.');
    const email = await findLinkEmail(token);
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
    if (error === 'registration_not_open') {
      throw new AppError(409, error, 'Registration is not open.');
    }

    const cookies = result.headers.getSetCookie();
    if (!location || error || cookies.length === 0) {
      throw new Error(
        'Magic link verification did not issue a session cookie.',
      );
    }
    res.set('Set-Cookie', cookies).status(204).end();
  },
);

emailSignIn.get(
  '/auth/magic-link/info',
  limitLinkInfo,
  setCallbackHeaders,
  requireNoBody,
  async (req, res) => {
    const { token } = linkToken.parse(req.query);
    const email = await findLinkEmail(token);
    if (!email) throw invalidLink();
    res.json({ email });
  },
);

function invalidLink() {
  return new AppError(
    400,
    'invalid_sign_in_link',
    'The sign-in link is invalid or expired.',
  );
}

async function findLinkEmail(token: string) {
  const identifier =
    MAGIC_LINK_PREFIX + createHash('sha256').update(token).digest('base64url');
  const pending = await db.verification.findFirst({
    where: { identifier, expiresAt: { gt: new Date() } },
    orderBy: { createdAt: 'desc' },
    select: { value: true },
  });
  return pending && getMagicLinkEmail(pending.value);
}

function getEmailRateLimitKey(email: string) {
  const atIndex = email.lastIndexOf('@');
  let local = email.slice(0, atIndex).split('+', 1)[0];
  let domain = email.slice(atIndex + 1);
  if (domain === 'gmail.com' || domain === 'googlemail.com') {
    local = local.replaceAll('.', '');
    domain = 'gmail.com';
  }
  return `${local}@${domain}`;
}
