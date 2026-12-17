CREATE TABLE "Visit" (
    "day" DATE NOT NULL,
    "visitorHash" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "country" TEXT,
    "city" TEXT,
    "isOnPhone" BOOLEAN NOT NULL,
    "hasInteracted" BOOLEAN NOT NULL DEFAULT false,
    "hasSignedUp" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "Visit_pkey" PRIMARY KEY ("day","visitorHash")
);

CREATE TABLE "SectionTime" (
    "day" DATE NOT NULL,
    "visitorHash" TEXT NOT NULL,
    "section" TEXT NOT NULL,
    "seconds" INTEGER NOT NULL,

    CONSTRAINT "SectionTime_pkey" PRIMARY KEY ("day","visitorHash","section")
);

ALTER TABLE "SectionTime" ADD CONSTRAINT "SectionTime_day_visitorHash_fkey" FOREIGN KEY ("day", "visitorHash") REFERENCES "Visit"("day", "visitorHash") ON DELETE CASCADE ON UPDATE CASCADE;
