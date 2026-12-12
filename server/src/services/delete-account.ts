import { isMasterAdminEmail, normalizeEmail } from '../lib/auth.js';
import { lockEmailSignIn } from '../lib/auth-database.js';
import { db } from '../lib/db.js';
import { AppError } from '../lib/errors.js';
import {
  getMagicLinkEmail,
  MAGIC_LINK_PREFIX,
} from '../lib/magic-link-record.js';
import { deleteLoneLeaderTeam, lockTeam } from './team-membership.js';

export async function deleteAccount(sessionId: string, email: string) {
  let isDeleted = false;
  while (!isDeleted) {
    isDeleted = await db.$transaction(async (tx) => {
      await lockEmailSignIn(tx, normalizeEmail(email));
      const session = await tx.session.findUnique({
        where: { id: sessionId, expiresAt: { gt: new Date() } },
        select: { user: { select: { id: true, email: true, teamId: true } } },
      });
      if (!session) {
        throw new AppError(
          401,
          'not_logged_in',
          'Sign in to delete your account.',
        );
      }
      const { user } = session;
      if (isMasterAdminEmail(user.email)) {
        throw new AppError(
          403,
          'forbidden',
          'The master admin account cannot be deleted.',
        );
      }

      // Lock the team before the user because team deletion clears member rows.
      const team = user.teamId ? await lockTeam(tx, user.teamId) : undefined;
      const [membership] = await tx.$queryRaw<{ teamId: string | null }[]>`
      SELECT "teamId" FROM "user" WHERE id = ${user.id} FOR UPDATE`;
      // Retry from the session lookup if the user moved while we waited.
      if (!membership || membership.teamId !== user.teamId) return false;
      if (team?.leaderId === user.id) {
        await deleteLoneLeaderTeam(tx, team.id);
      }

      const links = await tx.verification.findMany({
        where: { identifier: { startsWith: MAGIC_LINK_PREFIX } },
        select: { id: true, value: true },
      });
      const userEmail = normalizeEmail(user.email);
      const ids = links
        .filter(({ value }) => getMagicLinkEmail(value) === userEmail)
        .map(({ id }) => id);
      await tx.verification.deleteMany({ where: { id: { in: ids } } });
      // Foreign keys cascade to all provider accounts and sessions.
      await tx.user.delete({ where: { id: user.id } });
      return true;
    });
  }
}
