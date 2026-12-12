BEGIN;

ALTER TABLE "user" ADD COLUMN "teamId" TEXT;

CREATE TABLE "Team" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "leaderId" TEXT NOT NULL,
    "inviteToken" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Team_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "Team_name_length" CHECK (char_length("name") BETWEEN 3 AND 40)
);

CREATE UNIQUE INDEX "Team_name_ci_key" ON "Team"(lower("name" COLLATE pg_catalog."und-x-icu"));
CREATE UNIQUE INDEX "Team_inviteToken_key" ON "Team"("inviteToken");
CREATE INDEX "Team_leaderId_idx" ON "Team"("leaderId");
CREATE UNIQUE INDEX "user_id_teamId_key" ON "user"("id", "teamId");
CREATE INDEX "user_teamId_idx" ON "user"("teamId");

ALTER TABLE "user" ADD CONSTRAINT "user_teamId_fkey"
    FOREIGN KEY ("teamId") REFERENCES "Team"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Check membership at commit so the team and its first member can be written together.
ALTER TABLE "Team" ADD CONSTRAINT "Team_leaderId_id_fkey"
    FOREIGN KEY ("leaderId", "id") REFERENCES "user"("id", "teamId")
    ON DELETE NO ACTION ON UPDATE NO ACTION DEFERRABLE INITIALLY DEFERRED;

COMMIT;
