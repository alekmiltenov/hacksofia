import type { Prisma } from '../generated/prisma/client.js';
import { getRole, isMasterAdminEmail, normalizeEmail } from '../lib/auth.js';
import { lockEmailSignIn } from '../lib/auth-database.js';
import { db } from '../lib/db.js';
import { AppError } from '../lib/errors.js';
import { deleteMagicLinks } from '../lib/magic-link-record.js';
import {
  publicTeamSelect,
  serializePublicTeam,
  teamSnapshot,
} from '../lib/public-team.js';
import { scrubTeamLog, scrubUserLog, writeAdminLog } from './admin-log.js';
import { deleteLoneLeaderTeam, lockTeam, lockUser } from './team-membership.js';
import { findTeamResults } from './team-write.js';

type Target =
  | { userId: string; sessionId: string; email: string }
  | { userId: string; adminId: string };

export async function deleteAccount(target: Target) {
  let isDeleted = false;
  while (!isDeleted) {
    isDeleted = await db.$transaction((tx) =>
      deleteAccountInTransaction(tx, target),
    );
  }
}

async function deleteAccountInTransaction(
  tx: Prisma.TransactionClient,
  target: Target,
) {
  const isAdmin = 'adminId' in target;
  const where = { id: target.userId };
  const select = { email: true, role: true, teamId: true } as const;
  const email = isAdmin
    ? (await tx.user.findUnique({ where, select: { email: true } }))?.email
    : target.email;
  if (!email) throw new AppError(404, 'not_found', 'This user does not exist.');

  await lockEmailSignIn(tx, normalizeEmail(email));
  const user = await tx.user.findUnique({
    where: {
      ...where,
      ...(!isAdmin && {
        sessions: {
          some: { id: target.sessionId, expiresAt: { gt: new Date() } },
        },
      }),
    },
    select,
  });
  if (!user) {
    throw isAdmin
      ? new AppError(404, 'not_found', 'This user does not exist.')
      : new AppError(401, 'not_logged_in', 'Sign in to delete your account.');
  }
  if (user.email !== email) return false;
  if (isMasterAdminEmail(email)) {
    throw new AppError(
      403,
      'forbidden',
      'The master admin account cannot be deleted.',
    );
  }

  // Lock the team before the user because team deletion clears member rows.
  const team = user.teamId ? await lockTeam(tx, user.teamId) : undefined;
  await lockUser(tx, where.id);
  const current = await tx.user.findUnique({ where, select });
  if (!current || current.teamId !== user.teamId) return false;
  if (isAdmin && current.role === 'admin') {
    const actor = await tx.user.findUnique({
      where: { id: target.adminId },
      select: { email: true, emailVerified: true, role: true },
    });
    if (!actor || getRole(actor) !== 'master_admin') {
      throw new AppError(
        403,
        'forbidden',
        'Only the master admin can delete an admin account.',
      );
    }
  }
  if (team?.leaderId === where.id) {
    const deletedTeam =
      isAdmin &&
      (await tx.team.findUniqueOrThrow({
        where: { id: team.id },
        select: publicTeamSelect,
      }));
    const results = isAdmin && (await findTeamResults(tx, team.id));
    await deleteLoneLeaderTeam(tx, team.id);
    if (deletedTeam) {
      await writeAdminLog(tx, {
        adminId: target.adminId,
        action: 'team.delete',
        targetType: 'team',
        targetId: team.id,
        before: { ...teamSnapshot(serializePublicTeam(deletedTeam)), results },
        after: null,
      });
    }
  }
  // After the team.delete entry, so its snapshot is scrubbed too.
  const soloTeamId = team?.leaderId === where.id ? team.id : null;
  await scrubTeamLog(tx, where.id, soloTeamId);

  await deleteMagicLinks(tx, [normalizeEmail(email)]);
  // Foreign keys cascade to all provider accounts and sessions.
  await tx.user.delete({ where });
  await scrubUserLog(tx, where.id);
  if (isAdmin) {
    await writeAdminLog(tx, {
      adminId: target.adminId,
      action: 'user.delete',
      targetType: 'user',
      targetId: where.id,
      before: { id: where.id },
      after: null,
    });
  }
  return true;
}
