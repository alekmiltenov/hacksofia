import { Prisma } from '../generated/prisma/client.js';

type AdminLogEntry = {
  adminId: string;
  action: string;
  targetType: string;
  targetId: string;
  before: Prisma.InputJsonValue | null;
  after: Prisma.InputJsonValue | null;
};

export async function writeAdminLog(
  tx: Prisma.TransactionClient,
  { before, after, ...entry }: AdminLogEntry,
): Promise<void> {
  await tx.adminLog.create({
    data: {
      ...entry,
      before: before ?? Prisma.DbNull,
      after: after ?? Prisma.JsonNull,
    },
  });
}
