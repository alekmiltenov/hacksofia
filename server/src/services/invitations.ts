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
    select: { teamId: true, userId: true },
  });
  const team = found && (await lockTeam(tx, found.teamId));
  if (!found || !team) {
    throw new AppError(404, 'not_found', 'This invitation does not exist.');
  }
  if ((role === 'invitee' ? found.userId : team.leaderId) !== userId) {
    throw new AppError(
      403,
      'forbidden',
      role === 'invitee'
        ? 'Only the invited user can answer this invitation.'
        : 'Only the leader can cancel this invitation.',
    );
  }
  // Joining another team cancels invitations under the invitee lock.
  const [invitee] = await tx.$queryRaw<
    { name: string }[]
  >`SELECT name FROM "user" WHERE id = ${found.userId} FOR UPDATE`;
  const invitation = await tx.invitation.findUnique({
    where: { id },
    select: { status: true },
  });
  if (!invitee || !invitation) {
    throw new AppError(404, 'not_found', 'This invitation does not exist.');
  }
  if (invitation.status !== 'pending') {
    throw new AppError(
      409,
      'invitation_not_pending',
      'This invitation is no longer pending.',
    );
  }
  return { team, name: invitee.name };
}
