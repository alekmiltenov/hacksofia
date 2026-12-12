-- Read the deadline on the connection that inserts the user.
CREATE FUNCTION check_registration_deadline() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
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

CREATE TRIGGER user_registration_deadline
BEFORE INSERT ON "user"
FOR EACH ROW EXECUTE FUNCTION check_registration_deadline();
