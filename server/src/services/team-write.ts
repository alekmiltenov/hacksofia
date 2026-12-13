import { randomBytes } from 'node:crypto';
import type { Prisma } from '../generated/prisma/client.js';
import { AppError } from '../lib/errors.js';
import { publicTeamSelect } from '../lib/public-team.js';
import { isProfileComplete } from '../schemas/profile.js';
import {
  cancelPendingTeamItems,
  lockLeaderTeam,
  lockTeamOrThrow,
  lockUser,
} from './team-membership.js';

export async function createTeam(
  tx: Prisma.TransactionClient,
  {
    name,
    leaderId,
    isAdmin = false,
  }: {
    name: string;
    leaderId: string;
    isAdmin?: boolean;
  },
) {
  // Serialize creation with other changes to this user's membership.
  await lockUser(tx, leaderId);
  const user = await tx.user.findUnique({ where: { id: leaderId } });
  if (!user) {
    if (isAdmin) {
      throw new AppError(404, 'not_found', 'This user does not exist.');
    }
    throw new AppError(401, 'not_logged_in', 'Sign in to manage your team.');
  }
  if (!isAdmin && !isProfileComplete(user)) {
    throw new AppError(
      409,
      'profile_incomplete',
      'Complete your profile first.',
    );
  }
  if (user.teamId !== null) {
    throw new AppError(409, 'already_in_team', 'You already belong to a team.');
  }
  const { id } = await tx.team.create({
    data: {
      name,
      leaderId,
      inviteToken: randomBytes(32).toString('base64url'),
    },
    select: { id: true },
  });
  await tx.user.update({
    where: { id: leaderId, teamId: null },
    data: { teamId: id },
  });
  await cancelPendingTeamItems(tx, leaderId);
  return tx.team.findUniqueOrThrow({ where: { id }, select: publicTeamSelect });
}

export async function deleteTeam(
  tx: Prisma.TransactionClient,
  id: string,
  leaderId?: string,
) {
  if (leaderId === undefined) {
    await lockTeamOrThrow(tx, id);
  } else {
    await lockLeaderTeam(tx, id, leaderId, 'delete the team');
  }
  const team = await tx.team.findUniqueOrThrow({
    where: { id },
    select: publicTeamSelect,
  });
  await tx.team.delete({ where: { id } });
  return team;
}

export async function lockTrack(tx: Prisma.TransactionClient, trackId: string) {
  const [track] = await tx.$queryRaw<
    { id: string }[]
  >`SELECT id FROM "Track" WHERE id = ${trackId} FOR KEY SHARE`;
  return track;
}
