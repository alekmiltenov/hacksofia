import { randomBytes } from 'node:crypto';
import type { Prisma } from '../generated/prisma/client.js';
import { AppError } from '../lib/errors.js';
import { publicTeamSelect } from '../lib/public-team.js';
import { isProfileComplete } from '../schemas/profile.js';
import {
  addTeamMember,
  cancelPendingTeamItems,
  deleteLoneLeaderTeam,
  lockTeam,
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

export async function deleteTeam(tx: Prisma.TransactionClient, id: string) {
  await lockTeamOrThrow(tx, id);
  const team = await tx.team.findUniqueOrThrow({
    where: { id },
    select: publicTeamSelect,
  });
  const results = await findTeamResults(tx, id);
  await tx.team.delete({ where: { id } });
  return { team, results };
}

// Deleting a team deletes its results, so the log keeps them. The note stays
// out: it is free text and can name people.
export function findTeamResults(tx: Prisma.TransactionClient, teamId: string) {
  return tx.result.findMany({
    where: { teamId },
    select: { id: true, place: true, awardBg: true, awardEn: true },
    orderBy: { order: 'asc' },
  });
}

export async function moveTeamMember(
  tx: Prisma.TransactionClient,
  id: string,
  userId: string,
  deletesTeam = false,
) {
  const userQuery = {
    where: { id: userId },
    select: { teamId: true },
  } as const;
  const user = await tx.user.findUnique(userQuery);
  if (!user) {
    throw new AppError(404, 'not_found', 'This user does not exist.');
  }

  // Moves between the same two teams must lock them in the same order.
  const teamIds = [id];
  if (user.teamId && user.teamId !== id) teamIds.push(user.teamId);
  let previousLeaderId;
  for (const teamId of teamIds.sort()) {
    if (teamId === id) await lockTeamOrThrow(tx, id);
    else previousLeaderId = (await lockTeam(tx, teamId))?.leaderId;
  }

  await lockUser(tx, userId);
  const current = await tx.user.findUnique(userQuery);
  if (!current) {
    throw new AppError(404, 'not_found', 'This user does not exist.');
  }
  // Retry with fresh team locks if another transaction changed the membership.
  if (current.teamId !== user.teamId) return undefined;
  if (current.teamId === id) {
    throw new AppError(
      409,
      'already_in_team',
      'This user already belongs to this team.',
    );
  }
  let deletedTeam;
  let deletedResults;
  if (current.teamId && previousLeaderId === userId) {
    deletedTeam = await tx.team.findUniqueOrThrow({
      where: { id: current.teamId },
      select: publicTeamSelect,
    });
    deletedResults = await findTeamResults(tx, current.teamId);
    await deleteLoneLeaderTeam(tx, current.teamId);
  }
  await addTeamMember(tx, id, userId);
  // Last, so nobody is asked about a move that can't happen (a full team answers team_full first). Both teams are
  // locked, and throwing undoes the deletion, so the answer can't be out of date.
  if (deletedTeam && !deletesTeam) {
    throw new AppError(
      409,
      'move_deletes_team',
      'Moving this user deletes their team, which has no other members.',
      { teamName: deletedTeam.name },
    );
  }
  return { teamId: current.teamId, deletedTeam, deletedResults };
}

export async function lockTrack(tx: Prisma.TransactionClient, trackId: string) {
  const [track] = await tx.$queryRaw<
    { id: string }[]
  >`SELECT id FROM "Track" WHERE id = ${trackId} FOR KEY SHARE`;
  return track;
}
