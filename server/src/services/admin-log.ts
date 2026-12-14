import { Prisma } from '../generated/prisma/client.js';

type AdminLogEntry = {
  adminId: string;
  action: string;
  targetType: string;
  targetId: string;
  before: Prisma.InputJsonValue | null;
  after: Prisma.InputJsonValue | null;
};

const DELETED = JSON.stringify('[deleted]');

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
// user.update holds them; the other user entries hold roles. One statement, so
// thousands of entries stay inside the transaction timeout.
export async function scrubUserLog(
  tx: Prisma.TransactionClient,
  userId: string,
): Promise<void> {
  await tx.$executeRaw`
    UPDATE "AdminLog" SET
      "before" = CASE WHEN jsonb_typeof("before") = 'object' THEN (
        SELECT COALESCE(jsonb_object_agg(key, ${DELETED}::jsonb), '{}')
        FROM jsonb_object_keys("before") AS key
      ) ELSE "before" END,
      "after" = CASE WHEN jsonb_typeof("after") = 'object' THEN (
        SELECT COALESCE(jsonb_object_agg(key, ${DELETED}::jsonb), '{}')
        FROM jsonb_object_keys("after") AS key
      ) ELSE "after" END
    WHERE "targetType" = 'user' AND "targetId" = ${userId}
      AND "action" = 'user.update'`;
}

// A solo team's project links, stack and open roles can point to its only
// member (a repo under their GitHub handle), so they go with the account. That
// covers the team deleted with the account and gone teams whose team.delete
// snapshot lists the account as the only member.
export async function scrubTeamLog(
  tx: Prisma.TransactionClient,
  userId: string,
  soloTeamId: string | null,
): Promise<void> {
  await tx.$executeRaw`
    UPDATE "AdminLog" SET
      "before" = CASE WHEN jsonb_typeof("before") = 'object' THEN (
        SELECT COALESCE(jsonb_object_agg(key, CASE
          WHEN key IN ('stack', 'openRoles') THEN ${DELETED}::jsonb
          WHEN key = 'project' AND jsonb_typeof(value) = 'object' THEN (
            SELECT COALESCE(jsonb_object_agg(field, ${DELETED}::jsonb), '{}')
            FROM jsonb_object_keys(value) AS field
          )
          ELSE value END), '{}')
        FROM jsonb_each("before")
      ) ELSE "before" END,
      "after" = CASE WHEN jsonb_typeof("after") = 'object' THEN (
        SELECT COALESCE(jsonb_object_agg(key, CASE
          WHEN key IN ('stack', 'openRoles') THEN ${DELETED}::jsonb
          WHEN key = 'project' AND jsonb_typeof(value) = 'object' THEN (
            SELECT COALESCE(jsonb_object_agg(field, ${DELETED}::jsonb), '{}')
            FROM jsonb_object_keys(value) AS field
          )
          ELSE value END), '{}')
        FROM jsonb_each("after")
      ) ELSE "after" END
    WHERE "targetType" = 'team'
      AND ("before" ? 'project' OR "after" ? 'project')
      AND ("targetId" = ${soloTeamId} OR "targetId" IN (
        SELECT deleted."targetId" FROM "AdminLog" AS deleted
        WHERE deleted."targetType" = 'team' AND deleted."action" = 'team.delete'
          AND deleted."before" -> 'memberIds' = ${JSON.stringify([userId])}::jsonb
          AND NOT EXISTS (
            SELECT 1 FROM "Team" WHERE "Team"."id" = deleted."targetId"
          )
      ))`;
}
