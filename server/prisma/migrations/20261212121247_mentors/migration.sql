-- AlterTable
ALTER TABLE "Team" ADD COLUMN     "mentorId" TEXT;

-- CreateTable
CREATE TABLE "Mentor" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "company" TEXT,
    "expertiseBg" TEXT NOT NULL,
    "expertiseEn" TEXT,
    "bioBg" TEXT,
    "bioEn" TEXT,
    "contact" TEXT,
    "photoUrl" TEXT,
    "maxTeams" INTEGER NOT NULL DEFAULT 1,
    "isVisible" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "Mentor_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Team_mentorId_idx" ON "Team"("mentorId");

-- AddForeignKey
ALTER TABLE "Team" ADD CONSTRAINT "Team_mentorId_fkey" FOREIGN KEY ("mentorId") REFERENCES "Mentor"("id") ON DELETE SET NULL ON UPDATE CASCADE;
