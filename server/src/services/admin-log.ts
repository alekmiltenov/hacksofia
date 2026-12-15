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
const TEXT = '[text]';
const CHANGED_TEXT = '[changed text]';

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

// Free text (allergies, a result's note) can name people, so the log only says
// that it was set, changed (the markers differ although both sides have text)
// or emptied (null).
export function hideText(
  before: string | null,
  after: string | null,
): { before: string | null; after: string | null } {
  return {
    before: before ? TEXT : null,
    after: !after ? null : before && after !== before ? CHANGED_TEXT : TEXT,
  };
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
// covers the team deleted with the account and gone teams whose log shows the
// account as the only member.
export async function scrubTeamLog(
  tx: Prisma.TransactionClient,
  userId: string,
  soloTeamId: string | null,
): Promise<void> {
  const soloTeamIds = await findSoloTeamIds(tx, userId);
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
      AND ("targetId" = ${soloTeamId} OR (
        "targetId" = ANY(${soloTeamIds})
        AND NOT EXISTS (SELECT 1 FROM "Team" WHERE "Team"."id" = "targetId")
      ))`;
}

// Replays the team entries in order to see who the log last showed in each
// team: snapshots list the members, member_add and member_remove change them.
// A team that loses its last member is deleted, so a lone member stays.
async function findSoloTeamIds(
  tx: Prisma.TransactionClient,
  userId: string,
): Promise<string[]> {
  const entries = await tx.$queryRaw<
    {
      teamId: string;
      memberIds: string[] | null;
      movedId: string | null;
      fromId: string | null;
      toId: string | null;
    }[]
  >`
    SELECT "targetId" AS "teamId",
      COALESCE("after" -> 'memberIds', "before" -> 'memberIds') AS "memberIds",
      "after" ->> 'userId' AS "movedId",
      "before" ->> 'teamId' AS "fromId",
      "after" ->> 'teamId' AS "toId"
    FROM "AdminLog"
    WHERE "targetType" = 'team'
    ORDER BY "createdAt", "id"`;

  const members = new Map<string, Set<string>>();
  for (const { teamId, memberIds, movedId, fromId, toId } of entries) {
    if (memberIds) {
      members.set(teamId, new Set(memberIds));
    } else if (movedId) {
      const from = members.get(fromId ?? '');
      if (from && from.size > 1) from.delete(movedId);
      members.get(toId ?? '')?.add(movedId);
    }
  }

  return [...members]
    .filter(([, ids]) => ids.size === 1 && ids.has(userId))
    .map(([teamId]) => teamId);
}
