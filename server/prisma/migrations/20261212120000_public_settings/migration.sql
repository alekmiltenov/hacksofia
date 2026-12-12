-- AlterTable
ALTER TABLE "Settings" ADD COLUMN     "bannerBg" TEXT,
ADD COLUMN     "bannerEn" TEXT,
ADD COLUMN     "discordUrl" TEXT,
ADD COLUMN     "endsAt" TIMESTAMP(3),
ADD COLUMN     "leaderboardPublished" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "locationBg" TEXT,
ADD COLUMN     "locationEn" TEXT,
ADD COLUMN     "mentorSelectionOpensAt" TIMESTAMP(3),
ADD COLUMN     "startsAt" TIMESTAMP(3),
ADD COLUMN     "submissionDeadline" TIMESTAMP(3),
ADD COLUMN     "themeBg" TEXT,
ADD COLUMN     "themeEn" TEXT,
ADD COLUMN     "themeRevealed" BOOLEAN NOT NULL DEFAULT false;
