# Team membership

A user's nullable `teamId` is their only team membership. PostgreSQL checks that
each team has a leader whose `teamId` points back to it. Create a team with the
caller's `leaderId`, then assign its ID to the caller's `teamId` in the same
transaction. The foreign key checks the final state at commit.

Team deletion clears every member's `teamId`. A leader can be deleted only if
the same transaction removes their leadership reference. Issue #35 adds the API
rules for leadership transfer and allows deletion of a lone leader and their
team together.

Participant routes must check profile completion, permissions, and teamlessness
as applicable. Check teamlessness as part of the membership write so a concurrent
request can't reassign the same participant. Joining routes must serialize the
capacity check and the membership write in one transaction to enforce the
five-member limit.

PostgreSQL enforces name length, case-insensitive name uniqueness, and invite-token
uniqueness. The index uses ICU root collation for lowercasing across languages,
including Bulgarian, regardless of the database default. The migration requires
an ICU-enabled PostgreSQL 17 build, such as the local Docker image.

Team name validation in #34 should count Unicode code points after trimming to
match PostgreSQL's `char_length`. The unique expression index and deferred leader
constraint are defined in the migration because Prisma schema syntax can't
express them.
