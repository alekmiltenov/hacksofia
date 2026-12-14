import { APIError } from 'better-auth/api';
import { z } from 'zod';
import { Prisma } from '../generated/prisma/client.js';
import { db, googleSignInDb } from './db.js';

const registrationClosedError = z.object({
  driverAdapterError: z.object({
    cause: z.object({ originalCode: z.literal('HS001') }),
  }),
});

const authQueries = Prisma.defineExtension({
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

export const authDatabase = db.$extends(authQueries);
export const googleSignInDatabase = googleSignInDb.$extends(authQueries);

export async function lockEmailSignIn(
  tx: Pick<Prisma.TransactionClient, '$executeRaw'>,
  email: string,
) {
  // Serialize sign-in and link issuance with account edits and deletion.
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${email}, 0))`;
}
