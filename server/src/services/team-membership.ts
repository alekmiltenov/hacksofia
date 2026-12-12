import type { Prisma } from '../generated/prisma/client.js';
import { db } from '../lib/db.js';
import { AppError } from '../lib/errors.js';
import { publicTeamSelect } from '../lib/public-team.js';

export async function lockTeam(tx: Prisma.TransactionClient, id: string) {
  // FOR UPDATE also conflicts with the foreign key lock taken by a new member.
  const [team] = await tx.$queryRaw<
    { id: string; name: string; leaderId: string }[]
  >`SELECT id, name, "leaderId" FROM "Team" WHERE id = ${id} FOR UPDATE`;
  return team;
}

export async function lockLeaderTeam(
  tx: Prisma.TransactionClient,
  id: string,
  leaderId: string,
  action: string,
) {
  const team = await lockTeam(tx, id);
  if (!team) {
    throw new AppError(404, 'not_found', 'This team does not exist.');
  }
  if (team.leaderId !== leaderId) {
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
    if (userId === leaderId) {
      throw new AppError(
        409,
        'leader_must_transfer',
        'Transfer leadership before being removed from the team.',
      );
    }
    const [member] = await tx.user.updateManyAndReturn({
      where: { id: userId, teamId: id },
      data: { teamId: null },
      select: { email: true, locale: true },
    });
    if (!member) {
      throw new AppError(404, 'not_found', 'This user is not a team member.');
    }
    return { ...member, teamName: team.name };
  });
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
