-- AlterTable
ALTER TABLE "Team" ADD COLUMN "trackId" TEXT;

-- CreateIndex
CREATE INDEX "Team_trackId_idx" ON "Team"("trackId");

-- AddForeignKey
ALTER TABLE "Team" ADD CONSTRAINT "Team_trackId_fkey" FOREIGN KEY ("trackId") REFERENCES "Track"("id") ON DELETE SET NULL ON UPDATE CASCADE;
