# Team membership

A user's nullable `teamId` is their only team membership. PostgreSQL checks that
each team has a leader whose `teamId` points back to it. Create a team with the
caller's `leaderId`, then assign its ID to the caller's `teamId` in the same
transaction. The foreign key checks the final state at commit.

Team deletion clears every member's `teamId`. Deleting a user who leads a team
currently cascades to that team, so account deletion can proceed and the remaining
members become teamless. Issue #35 adds the account deletion and leave rules that
require leaders with other members to transfer leadership first.

Participant routes must check profile completion, permissions, and teamlessness
as applicable. Check teamlessness as part of the membership write so a concurrent
request can't reassign the same participant. Joining routes must serialize the
capacity check and the membership write in one transaction to enforce the
five-member limit.

PostgreSQL enforces name length, case-insensitive name uniqueness, and invite-token
uniqueness. The migration defines the name index on `lower(name)` and the deferred
leader constraint because Prisma schema syntax can't express those details.
