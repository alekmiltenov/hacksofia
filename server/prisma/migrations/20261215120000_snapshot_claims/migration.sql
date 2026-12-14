-- AlterTable
ALTER TABLE "SnapshotRun" DROP COLUMN "createdAt",
ADD COLUMN     "claimedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "finishedAt" TIMESTAMP(3);

-- Claims made before this migration ran the old way and are done.
UPDATE "SnapshotRun" SET "finishedAt" = "claimedAt";

ALTER TABLE "SnapshotRun" ALTER COLUMN "claimedAt" DROP DEFAULT;

-- AlterTable
ALTER TABLE "Team" ADD COLUMN     "snapshotRepoUrl" TEXT;
