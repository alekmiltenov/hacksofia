import type { Mentor, Prisma } from '../generated/prisma/client.js';

export async function lockMentor(tx: Prisma.TransactionClient, id: string) {
  const [mentor] = await tx.$queryRaw<Mentor[]>`
    SELECT * FROM "Mentor" WHERE id = ${id} FOR UPDATE`;
  return mentor;
}
