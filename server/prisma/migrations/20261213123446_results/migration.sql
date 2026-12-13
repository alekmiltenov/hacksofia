-- CreateTable
CREATE TABLE "Result" (
    "id" TEXT NOT NULL,
    "teamId" TEXT NOT NULL,
    "place" INTEGER,
    "awardBg" TEXT,
    "awardEn" TEXT,
    "note" TEXT,
    "order" INTEGER NOT NULL,

    CONSTRAINT "Result_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Result_teamId_idx" ON "Result"("teamId");

-- AddForeignKey
ALTER TABLE "Result" ADD CONSTRAINT "Result_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "Team"("id") ON DELETE CASCADE ON UPDATE CASCADE;
