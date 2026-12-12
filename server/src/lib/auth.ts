import { prismaAdapter } from '@better-auth/prisma-adapter';
import { betterAuth } from 'better-auth';
import { APIError } from 'better-auth/api';
import { magicLink } from 'better-auth/plugins/magic-link';
import { z } from 'zod';
import { Prisma } from '../generated/prisma/client.js';
import { db } from './db.js';
import { sendSignInEmail } from './email.js';
import { logger } from './logger.js';

export const authOrigin = new URL(
  z.httpUrl().parse(process.env.BETTER_AUTH_URL),
).origin;
const masterAdminEmail = process.env.MASTER_ADMIN_EMAIL;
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
