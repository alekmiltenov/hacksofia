import { AsyncLocalStorage } from 'node:async_hooks';
import {
  queueAfterTransactionHook,
  runWithTransaction,
} from '@better-auth/core/context';
import { prismaAdapter } from '@better-auth/prisma-adapter';
import { betterAuth } from 'better-auth';
import { magicLink } from 'better-auth/plugins/magic-link';
import { google, verifyGoogleIdToken } from 'better-auth/social-providers';
import { z } from 'zod';
import type { Prisma } from '../generated/prisma/client.js';
import {
  authDatabase,
  googleSignInDatabase,
  lockEmailSignIn,
} from './auth-database.js';
import { db } from './db.js';
import { sendSignInEmail } from './email.js';
import { logger } from './logger.js';

export const authOrigin = new URL(
  z
    .union([
      z.httpUrl(),
      z.url({ protocol: /^http$/, hostname: /^localhost$/ }),
    ])
    .refine(
      (url) =>
        process.env.NODE_ENV !== 'production' ||
        new URL(url).protocol === 'https:',
      'BETTER_AUTH_URL must use HTTPS in production.',
    )
    .parse(process.env.BETTER_AUTH_URL),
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
const googleTransaction = new AsyncLocalStorage<
  Pick<Prisma.TransactionClient, '$executeRaw' | '$queryRaw'>
>();
export const isGoogleSignInEnabled = Boolean(googleProvider);

const googleIdentity = z.object({
  sub: z.string().min(1).max(255),
  email: z.string().transform(normalizeEmail).pipe(z.email().max(254)),
  email_verified: z.literal(true),
  hd: z.string().trim().min(1).optional(),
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
        const tx = googleTransaction.getStore();
        if (!profile || !tx) return null;
        await lockEmailSignIn(tx, email);
        // A returning Google subject can still be linked to a different email.
        await tx.$queryRaw`SELECT u.id FROM "user" u JOIN account a ON a."userId" = u.id
          WHERE a."providerId" = 'google' AND a."accountId" = ${identity.data.sub}
          FOR UPDATE OF u`;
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
  advanced: {
    // Better Auth prepends __Secure- when useSecureCookies is true, even for custom prefixes.
    useSecureCookies: false,
    cookiePrefix: '__Host-better-auth',
    defaultCookieAttributes: { secure: true },
  },
  telemetry: { enabled: false },
  logger: { log: (level, message) => logger[level](message) },
  plugins: [
    magicLink({
      expiresIn: 15 * 60,
      storeToken: 'hashed',
      async sendMagicLink({ email, token }) {
        const link = getSignInConfirmUrl(token);
        // Release the database lock before contacting the email provider.
        await queueAfterTransactionHook(async () => {
          const user = await db.user.findUnique({
            where: { email },
            select: { locale: true },
          });
          await sendSignInEmail(email, link, user?.locale);
        });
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

export async function withSignInTransaction<T>(
  signIn: () => Promise<T>,
  email?: string,
) {
  const { adapter, options } = await auth.$context;
  const signInDatabase = email ? authDatabase : googleSignInDatabase;
  return runWithTransaction(
    {
      ...adapter,
      transaction: (run) =>
        signInDatabase.$transaction(async (tx) => {
          if (email) await lockEmailSignIn(tx, normalizeEmail(email));
          const transaction = prismaAdapter(tx, { provider: 'postgresql' })(
            options,
          );
          const signInAdapter: typeof transaction = {
            ...transaction,
            async create(args) {
              if (args.model !== 'user') return transaction.create(args);
              // If the deadline rejects signup, keep the link or OAuth state consumed.
              await tx.$executeRaw`SAVEPOINT create_auth_user`;
              try {
                return await transaction.create(args);
              } catch (error) {
                await tx.$executeRaw`ROLLBACK TO SAVEPOINT create_auth_user`;
                throw error;
              }
            },
          };
          return email
            ? run(signInAdapter)
            : googleTransaction.run(tx, () => run(signInAdapter));
        }),
    },
    signIn,
  );
}

// Mail scanners open links, so emails point to a page where the person confirms sign-in.
export function getSignInConfirmUrl(token: string) {
  const url = new URL('/sign-in/confirm', authOrigin);
  url.searchParams.set('token', token);
  return url.href;
}

export async function getSession(cookie?: string) {
  if (!cookie) return null;
  return auth.api.getSession({ headers: new Headers({ cookie }) });
}

export function getRole(user: {
  email: string;
  emailVerified: boolean;
  role: 'participant' | 'admin';
}) {
  return user.emailVerified && isMasterAdminEmail(user.email)
    ? 'master_admin'
    : user.role;
}

export function isMasterAdminEmail(email: string) {
  return Boolean(
    masterAdminEmail &&
    normalizeEmail(email) === normalizeEmail(masterAdminEmail),
  );
}

export function normalizeEmail(email: string) {
  return email.trim().toLowerCase();
}
