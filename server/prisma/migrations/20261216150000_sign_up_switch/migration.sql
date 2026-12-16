ALTER TABLE "Settings" ADD COLUMN "signUpsOpen" BOOLEAN NOT NULL DEFAULT true;

CREATE TABLE "WaitingEmail" (
    "email" TEXT NOT NULL,
    "locale" "Locale" NOT NULL DEFAULT 'en',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WaitingEmail_pkey" PRIMARY KEY ("email")
);

-- The user_registration_deadline trigger already calls this function.
CREATE OR REPLACE FUNCTION check_registration_deadline() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM "Settings" WHERE "id" = 1 AND NOT "signUpsOpen"
    ) THEN
        RAISE SQLSTATE 'HS002' USING MESSAGE = 'Registration is not open.';
    END IF;
    IF EXISTS (
        SELECT 1 FROM "Settings"
        WHERE "id" = 1
          AND "registrationDeadline" <= (clock_timestamp() AT TIME ZONE 'UTC')
    ) THEN
        RAISE SQLSTATE 'HS001' USING MESSAGE = 'Registration is closed.';
    END IF;
    RETURN NEW;
END;
$$;
