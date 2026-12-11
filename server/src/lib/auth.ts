import { prismaAdapter } from '@better-auth/prisma-adapter';
import { betterAuth } from 'better-auth';
import { APIError } from 'better-auth/api';
import { z } from 'zod';
import { db } from './db.js';
import { logger } from './logger.js';

export const authOrigin = new URL(
  z.httpUrl().parse(process.env.BETTER_AUTH_URL),
).origin;
const masterAdminEmail = process.env.MASTER_ADMIN_EMAIL;

export const auth = betterAuth({
  baseURL: authOrigin,
  secret: z.string().min(32).parse(process.env.BETTER_AUTH_SECRET),
  database: prismaAdapter(db, { provider: 'postgresql', transaction: true }),
  session: {
    expiresIn: 30 * 24 * 60 * 60,
    disableSessionRefresh: true,
    cookieCache: { enabled: false },
  },
  advanced: { useSecureCookies: true },
  telemetry: { enabled: false },
  logger: { log: (level, message) => logger[level](message) },
  databaseHooks: {
    user: {
      create: {
        before: async (user) => {
          const settings = await db.settings.findUnique({
            where: { id: 1 },
            select: { registrationDeadline: true },
          });
          const deadline = settings?.registrationDeadline;
          if (deadline && deadline.getTime() <= Date.now()) {
            throw APIError.from('CONFLICT', {
              code: 'registration_closed',
              message: 'Registration is closed.',
            });
          }

          return { data: { email: normalizeEmail(user.email) } };
        },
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

function normalizeEmail(email: string) {
  return email.trim().toLowerCase();
}
