-- AlterTable
ALTER TABLE "Team" ADD COLUMN     "snapshotAt" TIMESTAMP(3),
ADD COLUMN     "snapshotSha" TEXT;

-- CreateTable
CREATE TABLE "SnapshotRun" (
    "deadline" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SnapshotRun_pkey" PRIMARY KEY ("deadline")
);
