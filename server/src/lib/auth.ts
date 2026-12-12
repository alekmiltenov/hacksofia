import { prismaAdapter } from '@better-auth/prisma-adapter';
import { betterAuth } from 'better-auth';
import { APIError } from 'better-auth/api';
import { magicLink } from 'better-auth/plugins/magic-link';
import { google, verifyGoogleIdToken } from 'better-auth/social-providers';
import { z } from 'zod';
import { Prisma } from '../generated/prisma/client.js';
import { db } from './db.js';
import { sendSignInEmail } from './email.js';
import { logger } from './logger.js';

export const authOrigin = new URL(
  z.httpUrl().parse(process.env.BETTER_AUTH_URL),
).origin;
const masterAdminEmail = process.env.MASTER_ADMIN_EMAIL;
const googleClientId = process.env.GOOGLE_CLIENT_ID?.trim();
const googleClientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
const googleCredentials =
  googleClientId || googleClientSecret
    ? z
        .object({
          clientId: z.string().min(1),
          clientSecret: z.string().min(1),
        })
        .parse({ clientId: googleClientId, clientSecret: googleClientSecret })
    : undefined;
const googleProvider = googleCredentials && google(googleCredentials);
export const isGoogleSignInEnabled = Boolean(googleProvider);

const googleIdentity = z.object({
  sub: z.string().min(1).max(255),
  email: z.string().transform(normalizeEmail).pipe(z.email().max(254)),
  email_verified: z.literal(true),
  hd: z.string().trim().min(1).optional(),
});
const registrationClosedError = z.object({
  driverAdapterError: z.object({
    cause: z.object({ originalCode: z.literal('HS001') }),
  }),
});

const authDatabase = db.$extends({
  query: {
    user: {
      async create({ args, query }) {
        try {
          return await query(args);
        } catch (error) {
          if (
            error instanceof Prisma.PrismaClientKnownRequestError &&
            registrationClosedError.safeParse(error.meta).success
          ) {
            throw APIError.from('CONFLICT', {
              code: 'registration_closed',
              message: 'Registration is closed.',
            });
          }
          throw error;
        }
      },
    },
  },
});

export const auth = betterAuth({
  baseURL: authOrigin,
  secret: z.string().min(32).parse(process.env.BETTER_AUTH_SECRET),
  database: prismaAdapter(authDatabase, {
    provider: 'postgresql',
    transaction: true,
  }),
  socialProviders: googleProvider && {
    google: {
      ...googleProvider.options,
      disableIdTokenSignIn: true,
      disableDefaultScope: true,
      includeGrantedScopes: false,
      scope: ['openid', 'email'],
      async getUserInfo({ idToken }) {
        if (!idToken) return null;
        // The default code-flow profile reader decodes the ID token without verifying it.
        const claims = await verifyGoogleIdToken({
          token: idToken,
          audience: googleProvider.options.clientId,
        });
        const identity = googleIdentity.safeParse(claims);
        if (!identity.success) return null;
        const { email, hd } = identity.data;
        // A third-party mailbox can change hands after Google first verifies it.
        if (!email.endsWith('@gmail.com') && !hd) return null;
        const profile = await googleProvider.getUserInfo({ idToken });
        if (!profile) return null;
        return {
          user: { email, emailVerified: true, name: '' },
          data: profile.data,
        };
      },
    },
  },
  account: { updateAccountOnSignIn: false },
  session: {
    expiresIn: 30 * 24 * 60 * 60,
    disableSessionRefresh: true,
    cookieCache: { enabled: false },
  },
  advanced: { useSecureCookies: true },
  telemetry: { enabled: false },
  logger: { log: (level, message) => logger[level](message) },
  plugins: [
    magicLink({
      expiresIn: 15 * 60,
      storeToken: 'hashed',
      async sendMagicLink({ email, url }) {
        const user = await db.user.findUnique({
          where: { email },
          select: { locale: true },
        });
        const link = new URL(url);
        link.searchParams.delete('callbackURL');
        await sendSignInEmail(email, link.href, user?.locale);
      },
    }),
  ],
  databaseHooks: {
    account: {
      create: {
        before(account) {
          if (account.providerId !== 'google') return Promise.resolve();
          return Promise.resolve({
            data: {
              accessToken: null,
              refreshToken: null,
              idToken: null,
              accessTokenExpiresAt: null,
              refreshTokenExpiresAt: null,
            },
          });
        },
      },
    },
    user: {
      create: {
        before: (user) =>
          Promise.resolve({ data: { email: normalizeEmail(user.email) } }),
      },
    },
  },
});

export async function getSession(cookie?: string) {
  if (!cookie) return null;
  return auth.api.getSession({ headers: new Headers({ cookie }) });
}

export function getRole(user: {
  email: string;
  emailVerified: boolean;
  role: 'participant' | 'admin';
}) {
  return user.emailVerified &&
    masterAdminEmail &&
    normalizeEmail(user.email) === normalizeEmail(masterAdminEmail)
    ? 'master_admin'
    : user.role;
}

export function normalizeEmail(email: string) {
  return email.trim().toLowerCase();
}
