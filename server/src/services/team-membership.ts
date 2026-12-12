import type { Prisma } from '../generated/prisma/client.js';
import { AppError } from '../lib/errors.js';

export async function lockTeam(tx: Prisma.TransactionClient, id: string) {
  // FOR UPDATE also conflicts with the foreign key lock taken by a new member.
  const [team] = await tx.$queryRaw<{ id: string; leaderId: string }[]>`
    SELECT id, "leaderId" FROM "Team" WHERE id = ${id} FOR UPDATE`;
  return team;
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
