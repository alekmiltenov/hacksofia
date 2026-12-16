import type { Prisma } from '../generated/prisma/client.js';
import { db } from '../lib/db.js';
import { AppError } from '../lib/errors.js';
import { publicTeamSelect } from '../lib/public-team.js';
import { isProfileComplete } from '../schemas/profile.js';

const MAX_TEAM_SIZE = 5;

export async function joinTeam(
  tx: Prisma.TransactionClient,
  id: string,
  userId: string,
  inviteToken?: string,
) {
  const team = await lockTeam(tx, id);
  if (
    !team ||
    (inviteToken !== undefined && team.inviteToken !== inviteToken)
  ) {
    throw new AppError(
      404,
      'not_found',
      'This team or invite link does not exist.',
    );
  }

  await requireTeamlessUser(tx, userId);
  await addTeamMember(tx, id, userId);
}

// The lock keeps one person from joining or creating two teams at once, and
// their account from being deleted meanwhile.
export async function requireTeamlessUser(
  tx: Prisma.TransactionClient,
  userId: string,
) {
  await lockUser(tx, userId);
  const user = await tx.user.findUnique({ where: { id: userId } });
  if (!user) {
    throw new AppError(401, 'not_logged_in', 'Sign in to continue.');
  }
  if (!isProfileComplete(user)) {
    throw new AppError(
      409,
      'profile_incomplete',
      'Complete your profile first.',
    );
  }
  if (user.teamId !== null) {
    throw new AppError(409, 'already_in_team', 'You already belong to a team.');
  }
}

export async function addTeamMember(
  tx: Prisma.TransactionClient,
  id: string,
  userId: string,
) {
  if ((await tx.user.count({ where: { teamId: id } })) >= MAX_TEAM_SIZE) {
    throw new AppError(409, 'team_full', 'This team already has 5 members.');
  }

  await tx.user.update({
    where: { id: userId },
    data: { teamId: id, placedInTeamId: null },
  });
  await cancelPendingTeamItems(tx, userId);
}

export async function cancelPendingTeamItems(
  tx: Prisma.TransactionClient,
  userId: string,
) {
  await tx.joinRequest.updateMany({
    where: { userId, status: 'pending' },
    data: { status: 'cancelled' },
  });
  await tx.invitation.updateMany({
    where: { userId, status: 'pending' },
    data: { status: 'cancelled' },
  });
}

// Lock order. Every transaction that locks more than one thing takes them in
// this order, so two of them never wait for each other:
// 1. The sign-in lock of an email (lockEmailSignIn). Two emails in sorted
//    order.
// 2. The settings row (the repo snapshot does this before it touches teams).
// 3. A track, then a mentor, before the team that picks them. Deleting one
//    locks it first, then its teams by id.
// 4. Teams, by id when there are several. A team's results are locked after
//    the team.
// 5. Users, after their team. Deleting a team locks all its members, because
//    it clears their teamId. Nothing else locks more than one user.
export async function lockTeam(tx: Prisma.TransactionClient, id: string) {
  // FOR UPDATE also conflicts with the foreign key lock taken by a new member.
  const [team] = await tx.$queryRaw<
    {
      id: string;
      name: string;
      leaderId: string;
      inviteToken: string;
      mentorId: string | null;
    }[]
  >`SELECT id, name, "leaderId", "inviteToken", "mentorId" FROM "Team" WHERE id = ${id} FOR UPDATE`;
  return team;
}

export async function lockUser(tx: Prisma.TransactionClient, userId: string) {
  await tx.$queryRaw`SELECT id FROM "user" WHERE id = ${userId} FOR UPDATE`;
}

export async function lockTeamOrThrow(
  tx: Prisma.TransactionClient,
  id: string,
) {
  const team = await lockTeam(tx, id);
  if (!team) {
    throw new AppError(404, 'not_found', 'This team does not exist.');
  }
  return team;
}

export async function lockLeaderTeam(
  tx: Prisma.TransactionClient,
  id: string,
  leaderId: string,
  action: string,
) {
  return requireLeader(await lockTeam(tx, id), leaderId, action);
}

export function requireLeader<T extends { leaderId: string }>(
  team: T | null | undefined,
  userId: string,
  action: string,
) {
  if (!team) {
    throw new AppError(404, 'not_found', 'This team does not exist.');
  }
  if (team.leaderId !== userId) {
    throw new AppError(403, 'forbidden', `Only the leader can ${action}.`);
  }
  return team;
}

export async function transferLeadership(
  id: string,
  leaderId: string,
  userId: string,
) {
  return db.$transaction(async (tx) => {
    await lockLeaderTeam(tx, id, leaderId, 'transfer leadership');
    if (userId === leaderId) {
      throw new AppError(409, 'already_leader', 'Choose another team member.');
    }
    const member = await tx.user.findUnique({
      where: { id: userId, teamId: id },
      select: { id: true },
    });
    if (!member) {
      throw new AppError(404, 'not_found', 'This user is not a team member.');
    }
    return tx.team.update({
      where: { id },
      data: { leaderId: userId },
      select: publicTeamSelect,
    });
  });
}

export async function removeMember(
  id: string,
  leaderId: string,
  userId: string,
) {
  return db.$transaction(async (tx) => {
    const team = await lockLeaderTeam(tx, id, leaderId, 'remove a member');
    return removeTeamMember(tx, team, userId);
  });
}

export async function removeTeamMember(
  tx: Prisma.TransactionClient,
  team: { id: string; leaderId: string; name: string },
  userId: string,
) {
  if (userId === team.leaderId) {
    throw new AppError(
      409,
      'leader_must_transfer',
      'Transfer leadership before being removed from the team.',
    );
  }
  const [member] = await tx.user.updateManyAndReturn({
    where: { id: userId, teamId: team.id },
    data: { teamId: null },
    select: { email: true, locale: true },
  });
  if (!member) {
    throw new AppError(404, 'not_found', 'This user is not a team member.');
  }
  return { ...member, teamName: team.name };
}

export async function deleteLoneLeaderTeam(
  tx: Prisma.TransactionClient,
  id: string,
) {
  if ((await tx.user.count({ where: { teamId: id } })) > 1) {
    throw new AppError(
      409,
      'leader_must_transfer',
      'Transfer leadership before leaving the team.',
    );
  }
  await tx.team.delete({ where: { id } });
}
