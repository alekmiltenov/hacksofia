import type { Prisma } from '../generated/prisma/client.js';
import { getRole } from '../lib/auth.js';
import { AppError } from '../lib/errors.js';

export async function requireMasterAdmin(
  client: Prisma.TransactionClient,
  adminId: string,
  message: string,
) {
  const actor = await client.user.findUnique({
    where: { id: adminId },
    select: { email: true, emailVerified: true, role: true },
  });
  if (!actor || getRole(actor) !== 'master_admin') {
    throw new AppError(403, 'forbidden', message);
  }
}
