import type { Prisma } from '../generated/prisma/client.js';
import { AppError } from '../lib/errors.js';
import { lockTeam } from './team-membership.js';

export async function lockPendingInvitation(
  tx: Prisma.TransactionClient,
  id: string,
  userId: string,
  role: 'invitee' | 'leader',
) {
  const found = await tx.invitation.findUnique({
    where: { id },
    select: { teamId: true },
  });
  // Every answer takes the team lock first, so it sees the status other answers committed.
  // Joining another team cancels without that lock; accepting then fails in joinTeam's invitee check.
  const team = found && (await lockTeam(tx, found.teamId));
  const invitation =
    team &&
    (await tx.invitation.findUnique({
      where: { id },
      select: { userId: true, status: true, user: { select: { name: true } } },
    }));
  if (!team || !invitation) {
    throw new AppError(404, 'not_found', 'This invitation does not exist.');
  }
  if ((role === 'invitee' ? invitation.userId : team.leaderId) !== userId) {
    throw new AppError(
      403,
      'forbidden',
      role === 'invitee'
        ? 'Only the invited user can answer this invitation.'
        : 'Only the leader can cancel this invitation.',
    );
  }
  if (invitation.status !== 'pending') {
    throw new AppError(
      409,
      'invitation_not_pending',
      'This invitation is no longer pending.',
    );
  }
  return { team, name: invitation.user.name };
}
