import { APIError } from 'better-auth/api';
import { z } from 'zod';
import { Prisma } from '../generated/prisma/client.js';
import { db, googleSignInDb } from './db.js';

// Raised by the database trigger check_registration_deadline.
const registrationError = z.object({
  driverAdapterError: z.object({
    cause: z.object({ originalCode: z.enum(['HS001', 'HS002']) }),
  }),
});
const registrationErrors = {
  HS001: { code: 'registration_closed', message: 'Registration is closed.' },
  HS002: {
    code: 'registration_not_open',
    message: 'Registration is not open.',
  },
};

const authQueries = Prisma.defineExtension({
  query: {
    user: {
      async create({ args, query }) {
        try {
          return await query(args);
        } catch (error) {
          if (!(error instanceof Prisma.PrismaClientKnownRequestError)) {
            throw error;
          }
          const { data } = registrationError.safeParse(error.meta);
          if (!data) throw error;
          const { originalCode } = data.driverAdapterError.cause;
          throw APIError.from('CONFLICT', registrationErrors[originalCode]);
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
