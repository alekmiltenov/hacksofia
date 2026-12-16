import { Router, type ErrorRequestHandler } from 'express';
import { z, ZodError } from 'zod';
import {
  auth,
  authOrigin,
  isGoogleSignInEnabled,
  withSignInTransaction,
} from '../lib/auth.js';
import { AppError } from '../lib/errors.js';
import { logger } from '../lib/logger.js';
import { createRateLimiter } from '../lib/rate-limit.js';
import { requireNoBody } from '../lib/require-no-body.js';
import { requireSiteOrigin } from '../lib/require-site-origin.js';
import { verifyTurnstile } from '../lib/turnstile.js';
import { noInput } from '../schemas/fields.js';

const signInRequest = z.strictObject({
  turnstileToken: z.string().trim().min(1).max(2048),
});
const callbackFields = {
  state: z.string().regex(/^[A-Za-z0-9_-]{32}$/),
  iss: z
    .enum(['https://accounts.google.com', 'accounts.google.com'])
    .optional(),
};
const callbackQuery = z.union([
  z.strictObject({
    ...callbackFields,
    code: z.string().min(1).max(4096),
    scope: z.string().max(2048).optional(),
    authuser: z
      .string()
      .regex(/^\d{1,10}$/)
      .optional(),
    prompt: z.string().max(100).optional(),
    hd: z.string().max(253).optional(),
  }),
  z.strictObject({
    ...callbackFields,
    error: z.string().min(1).max(100),
    error_description: z.string().max(1024).optional(),
    error_uri: z.string().max(2048).optional(),
  }),
]);
const callbackHeaders = {
  'Cache-Control': 'no-store',
  'Referrer-Policy': 'no-referrer',
};
const limitGoogleSignIn = createRateLimiter({ headers: callbackHeaders });

// Every other failure is shown as google_sign_in_failed.
const SHOWN_ERRORS = ['registration_closed', 'registration_not_open'];

// Google's callback is a page load, so a failure goes back to the site instead of answering with JSON.
const redirectToSignUp: ErrorRequestHandler = (
  error: unknown,
  _req,
  res,
  _next,
) => {
  if (!(error instanceof AppError || error instanceof ZodError)) {
    logger.error({ err: error }, 'Unexpected request error');
  }
  const code =
    error instanceof AppError && SHOWN_ERRORS.includes(error.code)
      ? error.code
      : 'google_sign_in_failed';
  res.redirect(303, `/?signInError=${code}#register`);
};

export const googleSignIn = Router();

if (isGoogleSignInEnabled) {
  googleSignIn.post(
    '/auth/sign-in/google',
    limitGoogleSignIn,
    async (req, res) => {
      res.set(callbackHeaders);
      noInput.parse(req.query);
      const { turnstileToken } = signInRequest.parse(req.body);
      requireSiteOrigin(req, 'Start sign-in from the site origin.');
      await verifyTurnstile(turnstileToken);

      const { headers, response } = await auth.api.signInSocial({
        body: { provider: 'google', callbackURL: '/', disableRedirect: true },
        returnHeaders: true,
      });
      const cookies = headers.getSetCookie();
      if (!response.url || cookies.length === 0) {
        throw new Error(
          'Google sign-in did not issue an authorization URL and state cookie.',
        );
      }
      res.set('Set-Cookie', cookies).json({ url: response.url });
    },
  );

  googleSignIn.get(
    '/auth/callback/google',
    limitGoogleSignIn,
    (req, res, next) => {
      // HEAD requests must not consume OAuth state.
      if (req.method !== 'GET') return next('route');
      res.set(callbackHeaders);
      next();
    },
    requireNoBody,
    async (req, res) => {
      const query = callbackQuery.parse(req.query);
      const stateCookieName = (await auth.$context).createAuthCookie(
        'state',
      ).name;
      if (!hasNonEmptyCookie(req.headers.cookie, stateCookieName)) {
        throw new AppError(
          403,
          'forbidden',
          'Google sign-in failed. Request an email sign-in link.',
        );
      }
      const result = await withSignInTransaction(() =>
        auth.api.callbackOAuth({
          method: 'GET',
          params: { id: 'google' },
          query,
          headers: new Headers({ cookie: req.headers.cookie ?? '' }),
          asResponse: true,
        }),
      );
      const location = result.headers.get('Location');
      const redirect = location && new URL(location, authOrigin);
      const error = redirect && redirect.searchParams.get('error');
      if ('code' in query && error === 'registration_closed') {
        throw new AppError(409, error, 'Registration is closed.');
      }
      if ('code' in query && error === 'registration_not_open') {
        throw new AppError(409, error, 'Registration is not open.');
      }
      if (
        result.status >= 500 ||
        ('code' in query && error === 'internal_server_error')
      ) {
        throw new Error('Better Auth could not complete the Google callback.');
      }
      const cookies = result.headers.getSetCookie();
      if (
        !redirect ||
        redirect.href !== `${authOrigin}/` ||
        cookies.length === 0
      ) {
        throw new AppError(
          403,
          'forbidden',
          'Google sign-in failed. Request an email sign-in link.',
        );
      }
      return res.set('Set-Cookie', cookies).redirect(303, '/');
    },
  );
  googleSignIn.use('/auth/callback/google', redirectToSignUp);
}

function hasNonEmptyCookie(cookieHeader: string | undefined, name: string) {
  if (!cookieHeader) return false;
  const prefix = `${name}=`;
  return cookieHeader.split(';').some((pair) => {
    const trimmed = pair.trim();
    return (
      trimmed.startsWith(prefix) &&
      trimmed.slice(prefix.length).trim().length > 0
    );
  });
}
