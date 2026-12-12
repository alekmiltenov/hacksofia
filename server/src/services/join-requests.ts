import { db } from '../lib/db.js';
import { AppError } from '../lib/errors.js';
import { isProfileComplete } from '../schemas/profile.js';
import {
  joinTeam,
  lockLeaderTeam,
  lockTeam,
  lockUser,
} from './team-membership.js';

export const joinRequestSelect = {
  id: true,
  teamId: true,
  status: true,
  createdAt: true,
} as const;
const recipientSelect = { email: true, locale: true } as const;

export async function createJoinRequest(id: string, userId: string) {
  return db.$transaction(async (tx) => {
    const team = await lockTeam(tx, id);
    if (!team)
      throw new AppError(404, 'not_found', 'This team does not exist.');
    await lockUser(tx, userId);
    const user = await tx.user.findUnique({ where: { id: userId } });
    if (!user)
      throw new AppError(401, 'not_logged_in', 'Sign in to request to join.');
    if (!isProfileComplete(user)) {
      throw new AppError(
        409,
        'profile_incomplete',
        'Complete your profile first.',
      );
    }
    if (user.teamId !== null) {
      throw new AppError(
        409,
        'already_in_team',
        'You already belong to a team.',
      );
    }
    const pending = await tx.joinRequest.findFirst({
      where: { userId, teamId: id, status: 'pending' },
      select: { id: true },
    });
    if (pending) {
      throw new AppError(
        409,
        'request_already_pending',
        'You already have a pending request for this team.',
      );
    }
    const joinRequest = await tx.joinRequest.create({
      data: { userId, teamId: id },
      select: joinRequestSelect,
    });
    const leader = await tx.user.findUniqueOrThrow({
      where: { id: team.leaderId },
      select: recipientSelect,
    });
    return { joinRequest, leader, teamName: team.name };
  });
}

export async function resolveJoinRequest(
  id: string,
  userId: string,
  status: 'accepted' | 'declined' | 'cancelled',
) {
  return db.$transaction(async (tx) => {
    const request = await tx.joinRequest.findUnique({
      where: { id },
      select: { teamId: true, userId: true },
    });
    if (!request)
      throw new AppError(404, 'not_found', 'This join request does not exist.');

    if (status === 'cancelled' && request.userId !== userId) {
      throw new AppError(
        403,
        'forbidden',
        'Only the requester can cancel their join request.',
      );
    }
    const team =
      status === 'cancelled'
        ? await lockTeam(tx, request.teamId)
        : await lockLeaderTeam(
            tx,
            request.teamId,
            userId,
            'decide join requests',
          );
    if (!team)
      throw new AppError(404, 'not_found', 'This team does not exist.');

    // Other joins can cancel this request while we wait for the requester lock.
    await lockUser(tx, request.userId);
    const current = await tx.joinRequest.findUnique({
      where: { id },
      select: { status: true },
    });
    if (!current)
      throw new AppError(404, 'not_found', 'This join request does not exist.');
    if (current.status !== 'pending') {
      throw new AppError(
        409,
        'request_not_pending',
        'This join request is no longer pending.',
      );
    }

    // Set the chosen status first so joinTeam only cancels the other pending requests.
    await tx.joinRequest.update({ where: { id }, data: { status } });
    if (status === 'accepted') await joinTeam(tx, team.id, request.userId);
    if (status === 'cancelled') return null;
    const recipient = await tx.user.findUniqueOrThrow({
      where: { id: request.userId },
      select: recipientSelect,
    });
    return { ...recipient, teamName: team.name, status };
  });
}
