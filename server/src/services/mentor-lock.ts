import type { Mentor, Prisma } from '../generated/prisma/client.js';

export async function lockMentor(tx: Prisma.TransactionClient, id: string) {
  const [mentor] = await tx.$queryRaw<Mentor[]>`
    SELECT id, name, company, "expertiseBg", "expertiseEn", "bioBg", "bioEn",
           contact, "photoUrl", "maxTeams", "isVisible"
    FROM "Mentor" WHERE id = ${id} FOR UPDATE`;
  return mentor;
}
