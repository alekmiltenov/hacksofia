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

// A deleted account's profile values must go, but the audit trail stays. Only
// user.update holds them: other snapshots refer to people by id.
export async function scrubAdminLog(
  tx: Prisma.TransactionClient,
  userId: string,
): Promise<void> {
  const entries = await tx.adminLog.findMany({
    where: { action: 'user.update', targetId: userId },
  });
  for (const { id, before, after } of entries) {
    await tx.adminLog.update({
      where: { id },
      data: { before: redact(before), after: redact(after) },
    });
  }
}

function redact(snapshot: Prisma.JsonValue) {
  return Object.fromEntries(
    Object.keys(snapshot ?? {}).map((key) => [key, '[deleted]']),
  );
}
