# HackSofia API

## Errors

API errors return a JSON object with a stable `error` code and a human-readable `message`. Schema validation errors also include `fields`.

Every error has `Cache-Control: no-store`.

Malformed percent encoding in a path parameter returns `400 validation_failed`.

```json
{
  "error": "validation_failed",
  "message": "The request is invalid.",
  "fields": { "members.0.name": "too_short" }
}
```

Field paths use dots for nesting and numeric array indexes. An empty path refers to the whole value being validated. Field codes are `too_short` and `too_long` (text and lists), `too_low` and `too_high` (numbers), `unknown_field`, `invalid`, and `before_start` (`endsAt` is before `startsAt` in `PATCH /api/admin/settings`).

All text fields are trimmed of surrounding whitespace, must be well-formed Unicode without NUL characters, and reject empty strings after trimming with `400 validation_failed` (except `bannerBg` and `bannerEn` in `PATCH /api/admin/settings`, where an empty or whitespace-only string clears the public banner). Use `null` to clear nullable fields. A text field must hold one visible line: control characters (so line breaks and tabs), line and paragraph separators, characters that change the writing direction, and text with nothing visible return `fields: {"name":"invalid"}`. It is saved the way it shows: soft hyphens, zero-width spaces, word joiners, blank Braille cells and byte order marks are removed, a letter with a separate accent becomes one character (Unicode NFC), and several or unusual spaces (such as a no-break space) become one plain space. Text that is empty after that returns `too_short`. This does not apply to `bio`, `allergies`, `projectDescription`, the `note` of a result and the bios of mentors and judges. All `https://` URL fields are trimmed, well-formed, at most 500 characters, and reject whitespace or control characters.

| HTTP status | Code                             | When it occurs                                                                                                         |
| ----------- | -------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| 400         | `invalid_sign_in_link`           | The email sign-in link is invalid or expired.                                                                          |
| 400         | `validation_failed`              | Schema validation failed, the body is malformed or unreadable, or its media type, charset, or encoding is unsupported. |
| 401         | `not_logged_in`                  | The operation requires a valid session.                                                                                |
| 403         | `forbidden`                      | The request fails an origin, authorization, or OAuth check.                                                            |
| 403         | `turnstile_failed`               | The Turnstile challenge failed.                                                                                        |
| 404         | `not_found`                      | An API route or resource was not found.                                                                                |
| 409         | `account_changed`                | Another account is signed in than the one the request was made for (`X-Account-Id`).                                   |
| 409         | `already_in_team`                | The caller or target user already belongs to a team.                                                                   |
| 409         | `already_leader`                 | The proposed leader is already leading the team.                                                                       |
| 409         | `email_taken`                    | Another account already uses this email address.                                                                       |
| 409         | `invitation_already_pending`     | The team already has a pending invitation for this user.                                                               |
| 409         | `invitation_not_pending`         | The invitation is no longer pending.                                                                                   |
| 409         | `leader_must_transfer`           | A leader tried to remove themselves, or tried to leave or delete their account while other members remain.             |
| 409         | `mentor_already_chosen`          | The team has already chosen a mentor.                                                                                  |
| 409         | `mentor_full`                    | The mentor has no free spots or has more assigned teams than the requested capacity.                                   |
| 409         | `mentor_selection_closed`        | Mentor selection has not opened yet.                                                                                   |
| 409         | `move_deletes_team`              | An admin move would delete the user's solo team, and `deletesTeam` was not sent.                                       |
| 409         | `profile_incomplete`             | The caller needs to complete their profile before creating or joining a team.                                          |
| 409         | `registration_closed`            | Registration is closed for new accounts.                                                                               |
| 409         | `request_already_pending`        | The user already has a pending join request for this team.                                                             |
| 409         | `request_not_pending`            | The join request is no longer pending.                                                                                 |
| 409         | `results_changed`                | The results changed since the admin loaded them, so the new order was not saved.                                       |
| 409         | `submission_deadline_changed`    | The submission deadline changed while a manual snapshot ran; nothing was saved.                                        |
| 409         | `submission_deadline_not_passed` | A manual snapshot was requested before the submission deadline.                                                        |
| 409         | `submission_deadline_not_set`    | A manual snapshot was requested with no submission deadline set.                                                       |
| 409         | `team_full`                      | The team already has five members.                                                                                     |
| 409         | `team_name_taken`                | Another team already uses the name, ignoring case.                                                                     |
| 413         | `payload_too_large`              | The JSON body exceeds 100 KB (102,400 bytes).                                                                          |
| 429         | `too_many_requests`              | The request exceeded a rate limit.                                                                                     |
| 500         | `internal_error`                 | An unexpected error occurred. The response message is generic.                                                         |
| 503         | `database_unavailable`           | The database health check failed.                                                                                      |
| 503         | `email_delivery_failed`          | An outgoing email could not be delivered.                                                                              |
| 503         | `turnstile_unavailable`          | The Turnstile verification service could not be reached.                                                               |

Every change a signed-in person makes, and every request under `/api/admin`, can carry the header `X-Account-Id`: the `id` of the account the page shows. If the session belongs to another account (someone signed in in another tab), the answer is `409 account_changed`. Nothing is saved and the request counts towards no limit per person. Without the header there is no such check. The header gives no access, and without a session the answer is still `401 not_logged_in`. Signing in and out ignore it.

Limits per IP count the visitor's address from Cloudflare's `CF-Connecting-IP` header, an IPv6 address by its /56 network. Without that header (local development), they count the connection's address.

Changes by a signed-in person share one limit of 60 requests per minute per person, counted after the session check: `PATCH /api/me`, `DELETE /api/me`, and every `POST`, `PATCH` and `DELETE` route for teams, join requests, invitations and invite links outside `/api/admin`. Requests without a session get `401 not_logged_in` and count towards nobody. Many people behind one address don't use up each other's limit. Past it the answer is `429 too_many_requests` with `Retry-After` in seconds and `Cache-Control: no-store`. A few routes also have a limit of 20 requests per hour per person, named where it applies.

Opening a page by its address (such as `/teams`) is limited to 6000 requests per minute per IP, so that everyone at the venue can open pages through one address. The front page and the site's files have no limit.

## `GET /api/health`

- Access is public. Send no request body or query parameters.
- Returns `200 OK` with `{"status":"ok"}` when PostgreSQL responds. The check uses its own database connection, so it still answers when every other connection is busy. Other requests wait up to 30 seconds for a free connection. The check gives up after 5 seconds.
- Returns `400 validation_failed` for bodies or query parameters, `413 payload_too_large`, and `503 Service Unavailable` with `{"error":"database_unavailable","message":"The database is temporarily unavailable."}` when the database check fails.

## Public profiles

A public profile contains `id`, `name`, `school`, `grade`, `skills`, `github`, `bio`, `avatar`, and `lookingForTeam`. `school`, `grade`, `github`, `bio`, and `avatar` (an [avatar doodle](#avatar-doodle)) can be `null`. Profiles are available from signup, and a new account can have an empty `name` and `skills` array. All accounts use the same public fields. `lookingForTeam` is `true` when the account belongs to no team (but see `GET /api/people/:id` for admins). Creating or joining a team requires profile completion.

### `GET /api/people`

- Access is public. Send no request body. The query parameter `lookingForTeam` is required and accepts the literal `true`. Unknown and repeated query parameters are rejected.
- Returns `200 OK` with `{"people":[...]}` containing public profiles. Only people who can join a team are returned: participants (not admins or the master admin) who have no team and have a complete profile (see `isProfileComplete` under `GET /api/me`). So a profile with `lookingForTeam: true` is not necessarily in the filtered list. An empty result is `{"people":[]}`.
- Errors include `400 validation_failed`, `413 payload_too_large`, and `500 internal_error`.

### `GET /api/people/:id`

- Access is public. Send no request body or query parameters. The `id` path parameter uses ASCII letters, digits, hyphens, and underscores.
- Returns `200 OK` with `{"person":{...}}` containing the public profile. `lookingForTeam` is always `false` for admins and the master admin: they aren't participants.
- Errors include `400 validation_failed`, `404 not_found` for an unknown ID, `413 payload_too_large`, and `500 internal_error`.

## Public teams

A public team contains `id`, `name`, `leaderId`, `members`, `mentor`, `track`, `stack`, `openRoles`, `targetSize`, and `project`. `leaderId` identifies one of the members. Each entry in `members` is a public profile with `lookingForTeam: false`. `mentor` contains `id`, `name`, `company`, `expertiseBg`, `expertiseEn`, `contact`, and `photoUrl`, or is `null` when no mentor is selected. Public answers (`GET /api/teams` and `GET /api/teams/:id`) also give `null` while the team's mentor is hidden (`isVisible: false`). The team's own members still see that mentor in `GET /api/me` and in the answers of their team writes, and admins see it in every admin answer. Optional mentor fields are `null` when unset. `track` contains `id`, `nameBg`, and `nameEn` (`null` when untranslated), or is `null` when no track is selected. Deleting a track clears the selection. `stack` (technologies the team uses) and `openRoles` (roles the team still needs) are arrays of strings, empty until set. `targetSize` is the total team size the team wants, from 2 to 5, or `null` when unset. `project` is `{"title":...,"description":...,"repoUrl":...,"websiteUrl":...,"snapshotSha":...,"snapshotAt":...}`; `title`, `description`, `repoUrl` and `websiteUrl` are strings or `null` until a member sets them. `snapshotSha` is the repo's last commit before the submission deadline (see `POST /api/admin/snapshot`) and `snapshotAt` is the ISO 8601 time it was recorded; both are `null` until a snapshot is recorded. A snapshot belongs to the `repoUrl` it was taken from: while `repoUrl` is changed or cleared, both are `null`, and the next run records the new repo. The commit is at `<repoUrl>/tree/<snapshotSha>`, with a trailing `.git` removed from `repoUrl`.

### `GET /api/teams`

- Access is public. Send no request body or query parameters.
- Returns `200 OK` with `{"teams":[...]}` containing all public teams. An empty list is `{"teams":[]}`.
- Errors include `400 validation_failed`, `413 payload_too_large`, and `500 internal_error`.

### `GET /api/teams/:id`

- Access is public. Send no request body or query parameters. The `id` path parameter uses ASCII letters, digits, hyphens, and underscores.
- Returns `200 OK` with `{"team":{...}}` containing the public team.
- Errors include `400 validation_failed`, `404 not_found` for an unknown ID, `413 payload_too_large`, and `500 internal_error`.

## Team writes

All team writes require a valid session cookie and the configured site origin in the `Origin` header. Send no query parameters. The `id` parameter uses ASCII letters, digits, hyphens, and underscores.

These routes can return `400 validation_failed`, `401 not_logged_in`, `403 forbidden` for a missing or different origin or insufficient permissions, `413 payload_too_large`, `429 too_many_requests`, or `500 internal_error`. Routes with an `id` can also return `404 not_found` for an unknown team.

For creation, send JSON `{"name":"Team name"}`. The name must contain 3–40 Unicode code points after trimming. Creation and rename return `409 team_name_taken` when another team already has the name, ignoring case.

### `POST /api/teams`

- A teamless user with a complete profile creates the team and becomes its leader and first member in one transaction.
- The same transaction marks the caller's pending join requests and invitations as `cancelled`. Earlier decisions and other users' items are preserved. If creation fails, the caller's pending items keep their original status.
- Returns `201 Created` with `{"team":{...}}` in the public team format. The invite token is kept private.
- Returns `409 profile_incomplete` if the profile is incomplete or `409 already_in_team` if the caller already belongs to a team.

### `PATCH /api/teams/:id`

- Any team member can edit the project, `stack` and `openRoles`. Only the team leader can rename the team or change its track or `targetSize`. Other users, including admins who are not members, get `403 forbidden`.
- Send a JSON object with at least one of the fields below and no others. An omitted field keeps its value, and `null` clears a project field. A request with any rejected field saves nothing.
  - `name`: leader only, same rules as creation.
  - `trackId`: leader only, an existing track ID from `GET /api/tracks` or `null` to clear the selection. An unknown ID returns `400 validation_failed` with `fields: {"trackId":"invalid"}`.
  - `projectTitle`: 1–80 Unicode code points after trimming.
  - `projectDescription`: plain text, 1–2,000 Unicode code points after trimming. Line breaks are kept.
  - `repoUrl`: `https://github.com/<owner>/<repo>` with no trailing slash, extra path, query, or fragment. The owner uses letters, digits, and single hyphens, up to 39 characters. The repo uses letters, digits, `.`, `_`, and `-`, up to 100 characters. The server does not check that the repo exists or is public.
  - `websiteUrl`: any `https://` URL.
  - `stack`: an array of at most 10 items, each 1–30 Unicode code points after trimming. `[]` clears it.
  - `openRoles`: an array of at most 5 items, each 1–40 Unicode code points after trimming. `[]` clears it.
  - `targetSize`: leader only, an integer from 2 to 5, or `null` to clear it.
- `stack` and `openRoles` items cannot repeat, ignoring case (`fields: {"stack":"invalid"}`). Errors on one item name its index, for example `{"stack.0":"too_long"}`.
- Project text, `stack` and `openRoles` items, and website URLs cannot contain NUL characters or unpaired surrogates. `400 validation_failed` lists the rejected fields in `fields`, for example `{"projectTitle":"too_long","repoUrl":"invalid"}`.
- Returns `200 OK` with `{"team":{...}}` in the public team format.

### `POST /api/teams/:id/leave`

- Send no request body. Only a member of the team can leave. Returns `204 No Content` when the caller becomes teamless. If the caller is the lone leader, the team is deleted in the same transaction.
- A leader whose team has other members gets `409 leader_must_transfer` and keeps their membership.

### `DELETE /api/teams/:id`

- Send no request body. Only the team leader can delete the team. Returns `204 No Content` after deleting the team and making every member, including the leader, teamless. Members keep their accounts and sessions.

### `POST /api/teams/:id/leader`

- Only the team leader can transfer leadership. Send JSON `{"userId":"member-id"}` with no other fields. `userId` uses ASCII letters, digits, hyphens, and underscores.
- Returns `200 OK` with `{"team":{...}}` in the public team format. Both users stay on the team.
- Returns `404 not_found` if `userId` identifies no current member of this team, or `409 already_leader` if it identifies the current leader.

### `DELETE /api/teams/:id/members/:userId`

- Only the team leader can remove a member. Send no request body. `userId` uses ASCII letters, digits, hyphens, and underscores.
- Returns `204 No Content` after making the member teamless. Their account and sessions stay active.
- Returns `404 not_found` if `userId` identifies no current member of this team, or `409 leader_must_transfer` if it identifies the current leader.
- After the removal commits, the server attempts to email the removed member in their saved language. Delivery failure is logged and the response remains `204 No Content`. Delivery is attempted once per successful removal.
- In addition to the shared limit per person, this route is limited to 20 requests per hour per person.

### `POST /api/teams/:id/mentor`

- Only the team leader can pick a mentor. Send JSON `{"mentorId":"mentor-id"}` with no other fields. `mentorId` uses ASCII letters, digits, hyphens, and underscores.
- Returns `200 OK` with `{"team":{...}}` in the public team format. The selection takes one spot from `GET /api/mentors` when it commits.
- Returns `409 mentor_selection_closed` when `mentorSelectionOpensAt` is unset or in the future, `409 mentor_already_chosen` when the team already has a mentor, `404 not_found` for an unknown or hidden mentor, and `409 mentor_full` when the mentor has no free spots.

### `POST /api/teams/:id/invite-link/reset`

- Only the team leader can reset their team's invite link. Send no request body.
- Returns `200 OK` with `{"inviteToken":"..."}`. The previous token is invalid immediately after the reset commits.

### `POST /api/join/:token`

- A teamless user with a complete profile can join using the current invite token. Send no request body. The token can contain up to 128 ASCII letters, digits, hyphens, and underscores.
- Returns `200 OK` with `{"team":{...}}` in the public team format. Joining cancels all of the caller's pending join requests and invitations in the same transaction.
- Returns `404 not_found` for an unknown or replaced token. Conflicts return `409 profile_incomplete`, `409 already_in_team`, or `409 team_full`.

## Invitations

All invitation routes require a session. The four POST routes also require the site origin. IDs use ASCII letters, digits, hyphens, and underscores. Emails are sent in the recipient's saved language after the change commits; a delivery failure is logged and does not change the response.

Common errors on the four POST routes are `400 validation_failed`, `401 not_logged_in`, `403 forbidden` (the caller isn't the invitee for accept and decline, or the team leader for invite and cancel, or the `Origin` header is missing or different), `413 payload_too_large`, `429 too_many_requests`, and `500 internal_error`.

### `POST /api/teams/:id/invitations`

- Only the team leader can invite. Send JSON `{"userId":"user-id"}` with no other fields.
- Returns `201 Created` with `{"invitation":{"id","teamId","userId","status":"pending","createdAt"}}` and emails the invitee.
- Returns `404 not_found` for an unknown team or user, `409 already_in_team` if the user has a team, or `409 invitation_already_pending` if this team already has a pending invitation for the user.
- In addition to the shared limit per person, this route is limited to 20 requests per hour per person.

### `GET /api/teams/:id/invitations`

- Only the team leader can view the team's pending invitations. Send no request body or query parameters.
- Returns `200 OK` with `{"invitations":[{"id","createdAt","user"}]}`, oldest first, where `user` is the invitee in the public profile format. Accepted, declined and cancelled invitations are not listed. An empty list is `[]`. The response has `Cache-Control: no-store`.
- Returns `400 validation_failed`, `401 not_logged_in`, `403 forbidden` for anyone but the leader, or `404 not_found` for an unknown team.

### `POST /api/invitations/:id/accept`

- Only the invited user can accept. Send no request body.
- Returns `200 OK` with `{"team":{...}}` in the public team format. The invitation becomes `accepted`, the caller joins the team, and all of the caller's other pending join requests and invitations are cancelled in the same transaction. The leader is emailed.
- Returns `404 not_found` for an unknown invitation and `409 invitation_not_pending` once it was answered or cancelled. Joining can also return `409 profile_incomplete`, `409 already_in_team`, or `409 team_full`; the invitation then stays pending.

### `POST /api/invitations/:id/decline`

- Only the invited user can decline. Send no request body.
- Returns `204 No Content`; the invitation becomes `declined` and the leader is emailed.
- Returns `404 not_found` for an unknown invitation and `409 invitation_not_pending` once it was answered or cancelled.

### `POST /api/invitations/:id/cancel`

- Only the leader of the inviting team can cancel. Send no request body.
- Returns `204 No Content`; the invitation becomes `cancelled`. No email is sent.
- Returns `404 not_found` for an unknown invitation and `409 invitation_not_pending` once it was answered or cancelled.

## Join requests

All routes require a valid session cookie. POST routes also require the configured site origin in the `Origin` header.

Send no request body or query parameters. IDs use ASCII letters, digits, hyphens, and underscores. Common errors are `400 validation_failed`, `401 not_logged_in`, `403 forbidden` for insufficient permissions or a missing or different origin on writes, `404 not_found` for an unknown team or request, `413 payload_too_large`, `429 too_many_requests` on writes, and `500 internal_error`.

### `POST /api/teams/:id/join-requests`

- A teamless user with a complete profile can request to join. Returns `201 Created` with `{"joinRequest":{"id":"...","teamId":"...","status":"pending","createdAt":"..."}}`. Timestamps use ISO 8601.
- Returns `409 profile_incomplete`, `409 already_in_team`, or `409 request_already_pending`.
- Once the request commits, the server attempts to email the leader in their saved language. Delivery failure is logged and the response remains `201 Created`.
- In addition to the shared limit per person, this route is limited to 20 requests per hour per person.

### `GET /api/teams/:id/join-requests`

- Only the team leader can view the team's pending requests. Returns `200 OK` with `{"joinRequests":[...]}`, oldest first. Each request includes the creation response fields and `user` in the public profile format.

### `POST /api/join-requests/:id/accept`

- Only the team leader can accept. Returns `204 No Content` after adding the requester to the team, marking the request accepted, and cancelling their other pending join requests and invitations in one transaction.
- Returns `409 request_not_pending` for a resolved request. Membership conflicts return `409 profile_incomplete`, `409 already_in_team`, or `409 team_full` and leave the request pending.

### `POST /api/join-requests/:id/decline`

- Only the team leader can decline. Returns `204 No Content` after marking the request declined, or `409 request_not_pending` for a resolved request.
- After acceptance or decline commits, the server attempts to email the requester in their saved language. Delivery failure is logged and the response remains `204 No Content`.

### `POST /api/join-requests/:id/cancel`

- Only the requester can cancel. Returns `204 No Content` after marking the request cancelled, or `409 request_not_pending` for a resolved request.

## Public settings

### `GET /api/settings`

- Access is public. Send no request body or query parameters.
- Returns `200 OK` with `{"settings":{...}}`. Dates are ISO 8601 strings. Every field is `null` until an organizer sets it, except `signUpsOpen`, which defaults to `true`, the other booleans, which default to `false`, and `prizeEuros`, which defaults to `1000`: `signUpsOpen`, `registrationDeadline`, `startsAt`, `endsAt`, `locationBg`, `locationEn`, `discordUrl`, `mentorSelectionOpensAt`, `submissionDeadline`, `themeBg`, `themeEn`, `themeRevealed`, `bannerBg`, `bannerEn`, `leaderboardPublished`, and `prizeEuros`.
- `signUpsOpen` is the admins' switch for new accounts. While it is `false`, nobody new can create one, whatever `registrationDeadline` says: show that sign-ups aren't open and offer to leave an email (see [Sessions](#sessions)).
- `isGoogleSignInEnabled` is not an organizer setting. It is `true` only when the server has Google's credentials, so the frontend shows "Continue with Google" only then. When it is `false`, `POST /api/auth/sign-in/google` returns `404 not_found`.
- `themeBg` and `themeEn` are `null` until `themeRevealed` is `true`. An empty banner is returned as `null`, so the frontend shows a banner only when `bannerBg` or `bannerEn` is set. Pick the language field and fall back to Bulgarian.
- `prizeEuros` is a whole number of euros, or `null` when organizers hide the prize.
- `termsVersion` is not an organizer setting. It is the date of the last important change of the event rules or the privacy policy, for example `2026-12-15` (`TERMS_VERSION` in `server/src/schemas/profile.ts`). A new date asks everybody to agree again.
- When no settings exist yet, every organizer setting is `null` or `false`, except `signUpsOpen`, which is `true`, and `prizeEuros`, which is `1000`.
- Errors include `400 validation_failed`, `413 payload_too_large`, and `500 internal_error`.

## Visits

### `POST /api/visits`

- Access is public, from the site itself: the `Origin` header must match. The site sends it as a beacon a few seconds after it opens and whenever its tab is hidden or left, with the seconds since the last report. No query parameters are accepted.
- Send JSON with exactly these fields:

```json
{
  "utmSource": "poster",
  "referrer": "www.google.com",
  "hasInteracted": true,
  "seconds": { "hero": 12, "signUp": 30 }
}
```

- `utmSource` is the `utm_source` of the opened link (1-50 characters) and `referrer` the host name of the site before ours; either can be `null`, and a value that can't be read counts as `null`. `hasInteracted` is `true` once the person has pressed a link, button or field. `seconds` has whole seconds from 1 to 86400 for any of `hero`, `facts`, `how`, `sponsors`, `teams`, `signUp`, `faq`, `teamsPage`, `teamPage`, `mentorsPage`, `leaderboardPage`, `hackerPage`, `accountPage`, `joinPage`, `signInPage` and `legalPage`.
- Returns `204 No Content`. Reports of admins and of bots (by `User-Agent`) get the same answer and aren't counted.
- The reports of one visitor on one day (in Sofia) add up in one row, which keeps the source of the first one. A visitor is a keyed hash of the address and `User-Agent`. The key is random, lives only in the server's memory and is replaced every day, so nobody is followed from one day to the next. People behind one address with the same browser count as one, and a restart of the server counts that day's visitors again.
- Saved: source, country and city from Cloudflare's `CF-IPCountry` and `CF-IPCity` headers, phone or not, whether they pressed something, whether the signed-in account was created the same day, and the seconds. Not saved: the address, the `User-Agent`, the account or the time of day. Nothing is stored in the browser.
- The server uses the address and the session cookie for a moment, to make the hash, to leave out admins and to see when the account was created. The marks for country, city and sign-up are not tied to an account, but on a day with a single sign-up whoever can read the database can tell which account that visit was. Render and Cloudflare keep request logs of their own.
- Anyone can send made-up reports, so the numbers are a guide, not a proof.
- Errors are `400 validation_failed`, `403 forbidden` for another origin, `413 payload_too_large`, `429 too_many_requests` after 600 requests per minute per IP, and `500 internal_error`.

## Admin API

Admin requests use a database-backed session cookie. Every method except `GET` and `HEAD` requires an `Origin` header exactly matching the origin of `BETTER_AUTH_URL`. A missing or mismatched origin returns `403 forbidden` for an authenticated admin.

### `GET /api/admin/settings`

- Requires a valid database-backed session cookie for a stored admin or the verified master admin email. Send no request body or query parameters.
- Returns `200 OK` with `{"settings":{...}}` and `Cache-Control: no-store`. The object contains the editable fields listed under public settings. Dates are ISO 8601 strings and the singleton ID is omitted.
- Both theme values are returned as stored regardless of `themeRevealed`. Empty banner strings are preserved. When the settings row is absent, nullable fields default to `null`, `signUpsOpen` to `true`, the other booleans to `false` and `prizeEuros` to `1000`.
- Errors include `400 validation_failed` for bodies or query parameters (including repeated parameters), `401 not_logged_in` for a missing, invalid, expired, or revoked session, `403 forbidden` for participants, `413 payload_too_large`, and `500 internal_error`.

### `PATCH /api/admin/settings`

- Requires the same admin session as the GET endpoint and an `Origin` header exactly matching the origin of `BETTER_AUTH_URL`. Send no query parameters.
- Send a nonempty JSON object containing any of the editable fields. Omitted fields keep their values. `null` clears any nullable field.
- Dates accept ISO 8601 date-times with seconds and a timezone (`Z` or a numeric offset), with a UTC year from 1970 to 9999. `discordUrl` accepts an HTTPS URL or `null`. `locationBg` and `locationEn` accept 1–200 Unicode code points after trimming, `themeBg` and `themeEn` accept 1–100, and `bannerBg` and `bannerEn` accept 0–300, or `null`. An empty or whitespace-only banner hides that language's banner. Longer text returns `400 validation_failed` with `fields` set to `too_long` for that field. `signUpsOpen`, `themeRevealed` and `leaderboardPublished` accept booleans. `prizeEuros` accepts a whole number from 1 to 1,000,000,000, or `null` to hide the prize.
- `endsAt` cannot be before `startsAt` (the same moment is allowed). The check uses the settings as they would be saved, so it also applies when only one of the two dates is sent. A change that breaks it returns `400 validation_failed` with `fields: {"endsAt":"before_start"}` and saves nothing.
- Returns `200 OK` with the updated `{"settings":{...}}` in the same shape as the admin GET and `Cache-Control: no-store`. The update and its `settings.update` audit entry commit together. The first update has a `null` before snapshot when the singleton is absent.
- Errors include `400 validation_failed` for invalid, empty, or unknown input, `401 not_logged_in` for an invalid or missing session, `403 forbidden` for participants or a missing or mismatched origin, `413 payload_too_large`, and `500 internal_error`.

### `GET /api/admin/waiting-emails`

- Requires the same admin session as the settings. Send no request body or query parameters.
- Returns `200 OK` with `{"count":12}`: how many people left their email while `signUpsOpen` was `false`. The addresses themselves are never returned.
- Errors include `400 validation_failed`, `401 not_logged_in`, `403 forbidden`, and `500 internal_error`.

### `POST /api/admin/waiting-emails/send`

- Requires the same admin session and `Origin` header as the other admin writes. Send no request body or query parameters.
- Emails everybody waiting, in the language they used the site in, that registration is open, with a link to the website. It isn't a sign-in link. Nothing is sent by itself when sign-ups open.
- Returns `200 OK` with `{"sent":12}`. Emails go out 100 at a time, oldest first. Each batch that went out leaves the list, together with addresses the email provider refused (not counted in `sent`), and writes a `waiting_emails.send` log entry with `after: {"sent","rejected"}`.
- Errors include `400 validation_failed`, `401 not_logged_in`, `403 forbidden`, `409 sign_ups_not_open` while `signUpsOpen` is `false` or the registration deadline has passed, `503 email_delivery_failed` (whoever wasn't emailed yet stays on the list: send the request again), and `500 internal_error`.

### `GET /api/admin/statistics?days=30`

- Requires the same admin session as the settings. `days` is required: `7`, `30` or `90`, counting today (in Sofia). Send no request body.
- Returns `200 OK` with `Cache-Control: no-store`:

```json
{
  "statistics": {
    "visitors": 120,
    "interacted": 80,
    "sawSignUp": 40,
    "signUps": 12,
    "onPhone": 90,
    "averageSeconds": 75,
    "days": [{ "day": "2026-12-17", "visitors": 10, "signUps": 1 }],
    "sources": [
      { "source": "Google", "group": "search", "visitors": 50, "signUps": 5 }
    ],
    "places": [{ "country": "BG", "city": "Sofia", "visitors": 50 }],
    "sections": [{ "section": "hero", "visitors": 100, "averageSeconds": 12 }]
  }
}
```

- One person counts once a day, so someone who comes on three days is three visitors. `sawSignUp` had the sign-up form on screen, and `signUps` are visitors whose account was created that day: someone who signs up on one device and opens the site on another the same day counts twice. `averageSeconds` is per visitor, and in `sections` per visitor who saw the section.
- `days` has every day of the period, oldest first. `sources` and `places` (at most 100 each) start with the most visitors, `sections` with the longest average time.
- `group` is `search`, `ai`, `social`, `direct` or `other`. `source` is a name such as `Google` or `ChatGPT`, the host name of another site, the `utm_source` of a link, or `direct` when the browser didn't tell. `country` is a two-letter code and `city` English text; both can be `null`.
- Errors include `400 validation_failed`, `401 not_logged_in`, `403 forbidden`, and `500 internal_error`.

### `GET /api/admin/log`

- Requires a valid database-backed session cookie for the verified master admin. Send no request body or query parameters.
- Returns `200 OK` with `{"entries":[{"id","adminId","adminName","action","targetType","targetId","before","after","createdAt"}]}` and `Cache-Control: no-store`. Entries are newest first by `createdAt` (an ISO 8601 timestamp). The list is empty when there are no entries.
- `adminName` is the account's current name, or `null` if the account was deleted or the entry is an automatic one (`adminId` `"system"`, see `POST /api/admin/snapshot`). `adminId` remains available after deletion. `before` and `after` are JSON snapshots, with `null` for an absent state.
- Deleting an account, by its owner or an admin, replaces every value in the earlier `user.update` snapshots about it with `"[deleted]"` in the same transaction. If the deletion also deletes the account's solo team, every snapshot of that team (including the new `team.delete` entry) gets `"[deleted]"` for `stack`, `openRoles` and each `project` field, since a repo or website link can name its only member. The same happens to every team already gone (deleted by an admin or its leader, or left by its only member) whose log last showed the account as its only member. The log shows this by replaying the team's snapshots in order, with each `team.member_add` and `team.member_remove` entry changing the members (for example a solo team deleted when an admin moved its member to another team). Keys, ids, team names, actions and timestamps stay, and an empty snapshot stays `{}`. Teams that still exist or were deleted with other members keep their project links, and other snapshots refer to people by id only.
- A user's `allergies` (in `user.update`) and a result's `note` (in `result.create`, `result.update` and `result.delete`) are never copied into a snapshot, because they can name people. The value is `"[text]"` when there is a text, `"[changed text]"` on the `after` side when both sides have a text and they differ, and `null` when there is none. So `null` → `"[text]"` is set, `"[text]"` → `"[changed text]"` changed, `"[text]"` → `null` emptied, and `"[text]"` on both sides of a `result.update` means the note stayed the same. Every other field is logged as before.
- Errors include `400 validation_failed` for bodies or query parameters, `401 not_logged_in` for a missing, invalid, expired, or revoked session, `403 forbidden` for participants and for admins who aren't the master admin, `413 payload_too_large`, and `500 internal_error`.

### `POST /api/admin/snapshot`

- Requires the same admin session and `Origin` header as the other admin writes. Send no request body or query parameters.
- Records each team's repo snapshot for the current `submissionDeadline`. For every team with a `repoUrl`, the server asks the GitHub REST API for the newest commit made strictly before the deadline (`GET /repos/{owner}/{repo}/commits?until=<deadline minus 1 ms>&per_page=1`, since GitHub includes a commit made exactly at `until`; a trailing `.git` is removed from the repo name), stores its SHA in the team's `snapshotSha` and the current time in `snapshotAt`. All results and the log entry are saved together after the last GitHub answer, so a run that stops halfway saves nothing. A team whose `repoUrl` changed during the run, or that was deleted, is not recorded. With `GITHUB_TOKEN` set the requests use GitHub's higher rate limit; without it, GitHub allows 60 requests an hour.
- Returns `200 OK` with `{"snapshot":{"deadline","recorded","withoutRepo","failed":[{"teamId","name","reason"}]}}`. `recorded` and `withoutRepo` count teams. `reason` is `repo_not_found` (missing or private repo), `no_commits` (no commit before the deadline, or an empty repo), `rate_limited` (GitHub's primary or secondary rate limit: `429`, or `403` with `x-ratelimit-remaining: 0`, a `retry-after` header or a rate limit message; after the first one, the remaining teams are not sent to GitHub and are reported as `rate_limited` too), or `github_error` (any other GitHub answer or a network failure). A failed team keeps its earlier snapshot, and the other teams are still recorded. Running it again overwrites the snapshots it records.
- Every run writes one `snapshot.run` log entry: `targetType` is `snapshot`, `targetId` is the deadline, `before` is `null`, and `after` is the `snapshot` object above. For each team whose recorded commit it replaced with a different one, it also writes a `team.update` entry with `memberIds` and `project` (`repoUrl` of the snapshot and `snapshotSha`) before and after, so the earlier commit can be put back by hand. A first snapshot or the same commit again adds none.
- **Automatic run.** Once the deadline passes, the server checks every minute and runs the same snapshot by itself, once per deadline value, also across restarts. Moving the deadline lets it run again for the new value, and moving it back to an earlier value lets that one run again too: every run, also one by hand, deletes the claims of other deadline values. A run claims its deadline before it starts and marks it finished in the transaction that saves its results; a claim still unfinished after 15 minutes (the server restarted during the run) is taken over by the next check, and the run that lost its claim saves nothing. The server doesn't start the timer when `NODE_ENV` is `test`. Its log entries have `adminId` `"system"` (no account has this id), so the log endpoint shows them with `adminName: null`.
- Errors include `400 validation_failed` for a body or query parameters, `401 not_logged_in`, `403 forbidden` for participants or a missing or mismatched origin, `409 submission_deadline_not_set` when no deadline is set, `409 submission_deadline_not_passed` before the deadline, `409 submission_deadline_changed` when the deadline changed during the run (nothing is saved; run it again), `429 too_many_requests` after 10 manual runs in an hour (counted for all admins together, since they share GitHub's rate limit), and `500 internal_error`.

### `GET /api/admin/users`

- Requires a valid database-backed session cookie for a stored admin or the verified master admin email. Send no request body or query parameters.
- Returns `200 OK` with `{"users":[{"id","name","email","school","grade","skills","github","bio","avatar","tshirtSize","allergies","phone","termsVersion","termsAcceptedAt","allergiesConsentAt","locale","role","teamId","teamName","createdAt","isProfileComplete"}]}` and `Cache-Control: no-store`, ordered by `createdAt`. Private fields are included. Profile fields not yet filled in are `null` (`skills` is `[]`), and `teamId` and `teamName` are `null` for teamless users.
- `role` is `participant`, `admin`, or `master_admin`. `isProfileComplete`, `termsVersion`, `termsAcceptedAt`, and `allergiesConsentAt` mean the same as under `GET /api/me`. Sessions, accounts and tokens are never returned.
- Errors include `400 validation_failed` for bodies or query parameters, `401 not_logged_in` for a missing, invalid, expired, or revoked session, `403 forbidden` for participants, `413 payload_too_large`, and `500 internal_error`.

### `PATCH /api/admin/users/:id` and `DELETE /api/admin/users/:id`

- Require a valid database-backed admin session and the configured site origin in the `Origin` header. Send no query parameters.
- PATCH takes a nonempty JSON object. It accepts the same profile fields and values as `PATCH /api/me`, plus a valid `email` (up to 254 characters after trimming and lowercasing). The exception is `avatar`: admins can only send `null`, to remove a drawing, and any other value returns `400 validation_failed`. Admins can't agree for someone: `termsVersion` and `allergiesConsent` are unknown fields here, and so is `placedInTeamId`, and `allergies` needs no consent. Clearing `allergies` also clears `allergiesConsentAt`. Returns `200 OK` with `{"user":{...}}` in the same shape as each entry from `GET /api/admin/users`. An email change keeps the user ID, clears email verification and linked sign-in accounts, and revokes sessions and outstanding sign-in links for both addresses. To sign in again, request a fresh link at the new address. Google can then link using that verified address.
- DELETE takes no request body and returns `204 No Content`. It applies the same account cleanup and leadership rules as `DELETE /api/me`, and requires the master admin when the target has stored role `admin`.
- When the target has stored role `admin`, including the caller's own account, deleting the account or sending a PATCH that includes `email` requires the master admin. Other admins may still edit profile fields by omitting `email`. A request that violates this rule returns `403 forbidden`.
- Responses set `Cache-Control: no-store`. Errors include `400 validation_failed`, `401 not_logged_in`, `403 forbidden` for insufficient access, a mismatched origin, deletion of the configured master admin, or a change to or from the configured master address, and `404 not_found` for an unknown user. Conflicts are `409 email_taken` if another account uses the address and `409 leader_must_transfer` if the deleted user leads a team with other members. Other errors include `413 payload_too_large` and `500 internal_error`.
- Successful writes record `user.update` or `user.delete` in the admin log. Updates record changed profile values only. Deletes record only the user ID before deletion, with `null` after deletion.

## Admin CSV exports

### `GET /api/admin/export/participants.csv` and `GET /api/admin/export/teams.csv`

- Require a valid database-backed session cookie for a stored admin or the verified master admin email. Send no request body or query parameters.
- Return `200 OK` with `Content-Type: text/csv; charset=utf-8`, `Content-Disposition: attachment; filename="participants.csv"` (or `"teams.csv"`) and `Cache-Control: no-store`. The file is UTF-8 with a byte order mark so Excel shows Cyrillic correctly. It has a header row, CRLF line breaks, and RFC 4180 quoting for commas, quotes and line breaks. Text where a spreadsheet could start a formula gets a `'` there: when a value, a line inside it or the text after a `;` (Excel with `;` as separator starts a new cell there) starts with `=`, `+`, `-` or `@`, or their full-width forms, also after spaces and quotes, and before a leading tab or line break. Numbers that start with 0, such as phone numbers, get one too, so Excel keeps the 0. Unset values are empty. Open the files directly: Excel's old text import wizard splits a cell at its line breaks.
- `participants.csv` has one row per participant, oldest first, without the admins and the master admin (their `role` in `GET /api/admin/users` isn't `participant`), with the columns `name,email,school,grade,skills,github,bio,tshirtSize,allergies,phone,locale,team,createdAt`. These include private fields. `skills` is joined with `, `, `team` is the team name, and `createdAt` is an ISO 8601 date.
- `teams.csv` has one row per team, oldest first, with the columns `name,leaderName,leaderEmail,memberCount,members,track,mentor,projectTitle,projectDescription,repoUrl,websiteUrl,createdAt`. `members` lists member names joined with `; ` (the email for a member with no name), `track` is the Bulgarian track name, and `mentor` is the mentor name.
- Errors include `400 validation_failed` for bodies or query parameters, `401 not_logged_in`, `403 forbidden` for participants, `413 payload_too_large`, and `500 internal_error`.

## Public tracks

### `GET /api/tracks`

- Access is public. Send no request body or query parameters.
- Returns `200 OK` with `{"tracks":[{"id","nameBg","nameEn"}]}`, ordered by `nameBg`. `nameEn` is `null` when no English name is set; the frontend falls back to Bulgarian. The list is empty until organizers create tracks.
- Errors include `400 validation_failed`, `413 payload_too_large`, and `500 internal_error`.

## Public mentors

### `GET /api/mentors`

- Access is public. Send no request body or query parameters.
- Returns `200 OK` with `{"mentors":[{"id","name","company","expertiseBg","expertiseEn","bioBg","bioEn","contact","photoUrl","maxTeams","freeSpots"}]}`, ordered by `name`. Only visible mentors are listed. Optional fields are `null` when unset; the frontend falls back to Bulgarian for `expertiseEn` and `bioEn`.
- `freeSpots` is `maxTeams` minus the number of teams that picked the mentor, never below 0. The list is empty until organizers add mentors.
- Errors include `400 validation_failed`, `413 payload_too_large`, and `500 internal_error`.

## Public judges

### `GET /api/judges`

- Access is public. Send no request body or query parameters.
- Returns `200 OK` with `{"judges":[{"id","name","company","bioBg","bioEn","photoUrl"}]}`, ordered by `name`. Only visible judges are listed. Optional fields are `null` when unset; the frontend falls back to Bulgarian for `bioEn`. The list is empty until organizers add judges.
- Errors include `400 validation_failed`, `413 payload_too_large`, and `500 internal_error`.

## Public sponsors

### `GET /api/sponsors`

- Access is public. Send no request body or query parameters.
- Returns `200 OK` with `{"sponsors":[{"id","name","tier","logoUrl","websiteUrl"}]}`. Only visible sponsors are listed. `tier` is `alpha`, `beta`, `gamma`, or `partner`; the list is ordered by tier in that order, then by `name`. Optional fields are `null` when unset. The list is empty until organizers add sponsors.
- Errors include `400 validation_failed`, `413 payload_too_large`, and `500 internal_error`.

## Sessions

The `__Host-better-auth.session_token` cookie is `HttpOnly`, `Secure`, and `SameSite=Lax`, with path `/` and no `Domain` attribute. Sessions expire 30 days after creation and are checked against PostgreSQL. The registration deadline only applies to new accounts. An absent deadline leaves registration open. At and after the deadline, account creation fails with `409 registration_closed`. Existing accounts can still sign in, and existing sessions remain active until expiry or revocation.

While an admin keeps `signUpsOpen` `false`, account creation fails with `409 registration_not_open`, also before or after the deadline, and the email goes on a waiting list with the language of the site (English after a Google sign-in, which doesn't send one). Admins can email the list once sign-ups are open (`POST /api/admin/waiting-emails/send`). An email leaves the list when it has been sent or when its owner creates an account.

Turnstile checks must come from the `BETTER_AUTH_URL` hostname. Outside production, answers to Cloudflare's [test keys](https://developers.cloudflare.com/turnstile/troubleshooting/testing/) are also accepted, since those always report the hostname `example.com`; `.env.example` uses the always-pass test secret.

### `POST /api/auth/sign-in/magic-link`

- Access is public. Send JSON with `email`, `turnstileToken` and `locale` (`bg` or `en`, the language the site is showing) only. No query parameters are accepted. The email is trimmed and lowercased before validation and throttling. Pass the Cloudflare Turnstile widget response as `turnstileToken`.
- Returns `200 OK` with `{"success":true}` once the sign-in email has been sent or logged in development. The response is the same for new and existing addresses. The email is written in the requested `locale`, whether or not the address already has an account.
- While `signUpsOpen` is `false`, an address without an account gets no email: it goes on the waiting list with its `locale`. The response is the same `{"success":true}`, so it doesn't tell who has an account. For the same reason an address with an account is answered before its sign-in email goes out, so a failed delivery is only logged.
- Each canonicalized address gets five requests with a successful Turnstile check per one-hour window (stripping `+` subaddress tags from the local part, and for `gmail.com` / `googlemail.com`, stripping dots from the local part and normalizing the domain to `gmail.com`, while keeping the stored/delivered address as trimmed and lowercased). This endpoint also accepts 600 requests per minute per IP. A `429 too_many_requests` response includes `Retry-After` in seconds.
- Other errors are `400 validation_failed`, `403 turnstile_failed` for a rejected challenge, `413 payload_too_large`, `503 turnstile_unavailable`, `503 email_delivery_failed`, and `500 internal_error`.

### Email sign-in links

The sign-in email links to the frontend page `<BETTER_AUTH_URL origin>/sign-in/confirm?token=...`. Mail services often open links before the person does, so opening a link never signs anyone in. The page reads the address with `GET /api/auth/magic-link/info`, asks "Sign in as <email>?", warns if someone else is already signed in (`GET /api/me`), and signs in only when the person confirms, with `POST /api/auth/magic-link/verify`. Showing the address protects against an attacker sending their own link to a victim.

Tokens are 32 ASCII letters. Links expire 15 minutes after they are requested, are stored only as SHA-256 hashes, and can be confirmed once, also under concurrent confirmations. Responses from the two routes below, including `429` and errors the routes raise, set `Cache-Control: no-store` and `Referrer-Policy: no-referrer`. A body the shared JSON parser rejects before the request reaches the route (`400 validation_failed` for a body that is malformed or unreadable, such as bad JSON, broken compression, or a cut-off upload, or `413 payload_too_large`) gets the standard error response with the same two headers. `GET /api/auth/magic-link/info` and `POST /api/auth/magic-link/verify` return `400 invalid_sign_in_link` for an unknown, expired, or used token.

### `GET /api/auth/magic-link/info?token=...`

- Access is public. The token must be the only query parameter. Send no request body. Does not use up the link.
- Returns `200 OK` with `{"email":"..."}`, the trimmed, lowercased address the link signs in.
- Errors include `400 validation_failed`, `400 invalid_sign_in_link`, `413 payload_too_large`, and `500 internal_error`.
- Accepts 600 requests per minute per IP. A `429 too_many_requests` response includes `Retry-After` in seconds.

### `POST /api/auth/magic-link/verify`

- Access is public. Send JSON `{"token":"..."}` with no other fields, no query parameters, and the configured site origin in the `Origin` header.
- On success, uses up the link, verifies the email, creates the user if needed, sets the session cookie with a 30-day max age, and returns `204 No Content`. A browser that already had a session cookie gets the new account's cookie instead. Use `GET /api/me` to read the signed-in user.
- Errors set no cookie and keep the current session. They include `400 validation_failed`, `400 invalid_sign_in_link`, `403 forbidden` for a missing or different origin (the link stays usable), `409 registration_closed` for a new account at or after the registration deadline (the link is used up), `409 registration_not_open` for a new account while `signUpsOpen` is `false` (the link is used up and the email goes on the waiting list), `413 payload_too_large`, and `500 internal_error`.

### `POST /api/auth/sign-in/google`

- Access is public. Send JSON with `turnstileToken` only and the configured site origin in the `Origin` header. No query parameters are accepted.
- Returns `200 OK` with `{"url":"https://accounts.google.com/..."}` and a short-lived `__Host-better-auth.state` OAuth state cookie (`HttpOnly`, `Secure`, `SameSite=Lax`, path `/`, no `Domain` attribute). Navigate to `url` in the same browser so it can return the cookie on Google's callback.
- Set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` for a Google OAuth web client. Register `<BETTER_AUTH_URL origin>/api/auth/callback/google` as its authorized redirect URI. Leave both credentials unset to disable both Google routes.
- Errors include `400 validation_failed`, `403 forbidden` for a missing or different origin, `403 turnstile_failed`, `404 not_found` when Google is disabled, `413 payload_too_large`, `503 turnstile_unavailable`, and `500 internal_error`.

### `GET /api/auth/callback/google`

- Access is public through Google's authorization redirect. Send no request body. The query requires `state` and either `code` or `error`. On success, the optional Google parameters are `iss`, `scope`, `authuser`, `prompt`, and `hd`. On refusal, the optional parameters are `iss`, `error_description`, and `error_uri`.
- On success, returns `303 See Other` to `/` and sets the usual 30-day session cookie. Use `GET /api/me` to read the signed-in user.
- The server uses Google's verified subject to recognize returning Google users, and matches first-time Google sign-ins to an existing verified account by trimmed, lowercased email. Signing in preserves the stored email, profile, and role.
- Google sign-in requires a verified Gmail address or a verified Workspace address with a hosted-domain (`hd`) claim in the signed ID token. For other addresses, request and redeem a link using the email sign-in endpoints above. That proves control of the mailbox and signs the user in without linking Google. [Google's email authority rules](https://developers.google.com/identity/gsi/web/guides/verify-google-id-token)
- A failure also returns `303 See Other`, because the browser loads this address as a page: to `/?signInError=<code>#register`, the sign-up section, which shows the message. `<code>` is `registration_closed` for a new account after registration closes, `registration_not_open` for a new account while `signUpsOpen` is `false` (the email goes on the waiting list), and `google_sign_in_failed` for everything else: a cancelled or rejected OAuth flow, a missing, invalid or expired state, a rejected Google identity, an invalid query, too many requests, or an unexpected error (logged). It creates no account or session and sets no cookie.
- Errors are JSON only when the request never reaches this route: `404 not_found` when Google is disabled, and a body the shared JSON parser rejects (`400 validation_failed` or `413 payload_too_large`).
- Both Google routes share a limit of 600 requests per minute per IP. Past it, `POST /api/auth/sign-in/google` returns `429 too_many_requests` with `Retry-After` in seconds. Both routes set `Cache-Control: no-store` and `Referrer-Policy: no-referrer`.

### `GET /api/me`

- Access is public. Send the session cookie to read your own profile. Send no body. No query parameters are accepted.
- Returns `200 OK` with `{"user":null}` when the session is missing, invalid, expired, or revoked.
- With a valid session, returns `200 OK` with `user`, `team`, `joinRequests`, and `invitations`. `team` contains the public fields for the user's team plus its current `inviteToken`, or `null` when the user has no team. The user fields are `id`, `name`, `email`, `school`, `grade`, `skills`, `github`, `bio`, `avatar`, `tshirtSize`, `allergies`, `phone`, `termsVersion`, `termsAcceptedAt`, `allergiesConsentAt`, `locale`, `role`, `placedInTeamId`, and `isProfileComplete`. The initial name may be empty, nullable profile fields default to `null`, and skills default to `[]`.
- `joinRequests` lists the signed-in user's pending requests, oldest first, as `{"id","createdAt","team":{"id","name"}}` entries. An empty list is `[]`.
- `invitations` lists the signed-in user's pending invitations, oldest first, as `{"id","createdAt","team":{"id","name"}}` entries. An empty list is `[]`.
- `role` is `participant` or `admin`, or `master_admin` when the user's verified email matches the configured master admin address.
- `isProfileComplete` is `true` when the saved `name`, `school`, `grade`, `skills`, `tshirtSize`, and `phone` all meet the rules below and `termsVersion` is the current one from `GET /api/settings`.
- `termsVersion` and `termsAcceptedAt` are the version of the event rules and the privacy policy the user last agreed to, and when. `allergiesConsentAt` is when the user agreed to the storing of their allergies. It can be `null` while `allergies` is set: for accounts from before the consent existed, or when an admin filled the field in.
- `placedInTeamId` is the ID of the team an admin last put the user in, or `null`. While it equals `team.id`, the inbox tells the user about it; they dismiss the notice with `PATCH /api/me`. Joining a team in any other way clears it.
- Responses set `Cache-Control: no-store`. Errors include `400 validation_failed` and `500 internal_error`.

### `PATCH /api/me`

- Requires a valid session cookie and the configured site origin in the `Origin` header. Send a JSON object with at least one field to update. No query parameters are accepted.
- Omitted fields keep their saved values. An empty object returns `400 validation_failed`. Use `null` to clear `github`, `bio`, `allergies`, or `avatar`. Unknown fields and changes to identity, role, or team membership return `400 validation_failed`.
- Returns `200 OK` with the same response shape as authenticated `GET /api/me`, including `user.isProfileComplete` computed from the saved profile.
- Responses set `Cache-Control: no-store`. Errors include `400 validation_failed`, `401 not_logged_in`, `403 forbidden` for a missing or different origin, `413 payload_too_large`, `429 too_many_requests`, and `500 internal_error`.

| Field              | Accepted values                                                                                                                                                                                     |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `name`             | 2–60 characters after trimming surrounding whitespace                                                                                                                                               |
| `school`           | 2–100 characters after trimming surrounding whitespace                                                                                                                                              |
| `grade`            | String `8` through `12` or `uni1` through `uni6`                                                                                                                                                    |
| `skills`           | Array of distinct keys from `frontend`, `backend`, `mobile`, `ai_ml`, `data`, `design`, `hardware`, `devops`, `gamedev`, `security`, `business`. At least one key is required.                      |
| `github`           | 1–39 ASCII letters or digits with single hyphens allowed between them. Surrounding whitespace is trimmed. Can be `null`.                                                                            |
| `bio`              | 1–300 characters after trimming, or `null`                                                                                                                                                          |
| `tshirtSize`       | `XS`, `S`, `M`, `L`, `XL`, or `XXL`                                                                                                                                                                 |
| `allergies`        | 1–200 characters after trimming, or `null`                                                                                                                                                          |
| `phone`            | 7–15 digits after trimming surrounding whitespace. An optional leading `+` must be followed by a nonzero digit. Spaces between digits and dashes are rejected.                                      |
| `avatar`           | An [avatar doodle](#avatar-doodle) string, or `null`                                                                                                                                                |
| `locale`           | `bg` or `en`. New accounts start as `en`; the web app sends the site's language with the first profile save.                                                                                        |
| `termsVersion`     | The current `termsVersion` from `GET /api/settings`, sent when the user agrees to the rules and the privacy policy. Any other version is `invalid`. The server saves the time as `termsAcceptedAt`. |
| `allergiesConsent` | `true`, required with every `allergies` text and not accepted without one. The server saves the time of the first one as `allergiesConsentAt`; `allergies: null` deletes it.                        |
| `placedInTeamId`   | `null` only, to dismiss the notice about the team an admin put the user in.                                                                                                                         |

### Avatar doodle

A participant's drawing on their team-page silhouette. It is a grid of 40 columns × 64 rows (the 100×160 figure box), stored row by row from the top left. Each cell is 2 bits: `0` no dot, `1` small, `2` medium, `3` large. The 2,560 cells are packed into 640 bytes, most significant bits first, so the first cell is the top two bits of the first byte.

The string is `v1.` followed by the base64url encoding of those 640 bytes without padding, 857 characters in total. The server decodes it. Any other prefix, alphabet or decoded length, and nonzero unused bits in the last character, return `400 validation_failed` with `fields.avatar`. Colours are not stored: the frontend draws the dots in the theme's ink and accent colours.

### `DELETE /api/me`

- Requires a valid session cookie and the configured site origin in the `Origin` header. Send no request body or query parameters.
- Returns `204 No Content` and expires the session cookie. One transaction deletes your profile, linked provider accounts, all sessions, and outstanding email sign-in links for your address. Previously issued cookies and links cannot sign in again.
- If you are a lone leader, the same transaction also deletes your team. If you are a nonleader member, your account is removed and the team remains. A leader with other members gets `409 leader_must_transfer` and keeps their account and session.
- A fresh sign-in after deletion can create a new account while registration is open. At or after the deadline, it returns `409 registration_closed`.
- Responses set `Cache-Control: no-store`. Errors include `400 validation_failed`, `401 not_logged_in` for a missing, invalid, expired, or revoked session, `403 forbidden` for a missing or different origin or the configured master admin account, `413 payload_too_large`, `429 too_many_requests`, and `500 internal_error` if deletion fails and rolls back.

### `POST /api/auth/sign-out`

- Access is public. Requests with a cookie must send the configured site origin in the `Origin` header. Send no body. No query parameters are accepted.
- Returns `200 OK` with `{"success":true}`. When a cookie is supplied with the configured origin, the response expires it and deletes any active session it identifies from PostgreSQL. Replaying the old cookie cannot restore access. Other sessions are unaffected.
- Returns success for missing, expired, or already revoked sessions. Requests without a cookie receive no `Set-Cookie` header.
- Responses set `Cache-Control: no-store`. Errors include `400 validation_failed`, `403 forbidden`, and `500 internal_error`.

## Admin incomplete teams

### `GET /api/admin/teams/incomplete`

- Requires an admin or master admin session cookie. Send no request body or query parameters.
- Returns `200 OK` with `teams` and `teamlessParticipants` arrays. Teams, their members, and teamless participants are each ordered by `id`.
- Each team includes `id`, `name`, `members` (each with `id`, `name`, and `email`), and `reasons`. The reasons list includes every applicable code in this order, `one_member`, `missing_project_title`, `missing_project_description`, `missing_repo_url`. A project field is missing if it is null or empty. The website is optional.
- Each teamless participant includes `id`, `name`, `email`, `school`, `grade`, and `skills`. Unset school and grade are `null`, an unset name is an empty string, and unset skills are an empty array.
- Responses set `Cache-Control: no-store`. Errors include `400 validation_failed`, `401 not_logged_in`, `403 forbidden`, `413 payload_too_large`, and `500 internal_error`.

## Master admin: manage admins

All `/api/admin/admins` endpoints require a valid database-backed session cookie for the verified master admin (`MASTER_ADMIN_EMAIL` with `emailVerified: true`). Plain admins (`role = admin`) and participants receive `403 forbidden`. Non-GET requests also require an `Origin` header matching `BETTER_AUTH_URL`. Responses set `Cache-Control: no-store`.

### `GET /api/admin/admins`

- Send no request body or query parameters.
- Returns `200 OK` with `{"admins":[{"id","name","email"}]}`, ordered by `createdAt` then `id`. The list includes the verified master admin and every user with `role = admin` (without duplicates).
- Errors include `400 validation_failed`, `401 not_logged_in`, `403 forbidden`, `413 payload_too_large`, and `500 internal_error`.

### `POST /api/admin/admins`

- Send JSON `{"userId":"..."}` with no other fields and no query parameters. `userId` uses ASCII letters, digits, hyphens, and underscores.
- Grants `admin` access to the user and writes an `admin.grant` entry (`targetType: "user"`, `before: {"role":"participant"}`, `after: {"role":"admin"}`) to the admin log in one transaction.
- Idempotent: if the user already has `role = admin` or is the verified master admin (`MASTER_ADMIN_EMAIL` with `emailVerified: true`), no database change or log entry is written (so the verified master admin's stored `role` stays untouched).
- Returns `200 OK` with `{"admin":{"id","name","email"}}`.
- Errors include `400 validation_failed`, `401 not_logged_in`, `403 forbidden`, `404 not_found` for an unknown `userId`, `413 payload_too_large`, and `500 internal_error`.

### `DELETE /api/admin/admins/:userId`

- Send no request body or query parameters. `userId` uses ASCII letters, digits, hyphens, and underscores.
- Revokes `admin` access (`role = participant`) and writes an `admin.revoke` entry (`targetType: "user"`, `before: {"role":"admin"}`, `after: {"role":"participant"}`) to the admin log in one transaction. Existing sessions for that user remain active as a participant and lose admin access on their next request.
- Idempotent: if the user is not an admin (`role = participant`, and not the verified master admin), no database change or log entry is written.
- Returns `204 No Content`.
- Errors include `400 validation_failed`, `401 not_logged_in`, `403 forbidden` (including when targeting the verified master admin, who cannot be demoted), `404 not_found` for an unknown `userId`, `413 payload_too_large`, and `500 internal_error`.

## Admin tracks

### `GET /api/admin/tracks`

- Requires an admin or master admin session cookie. Send no request body or query parameters.
- Returns `200 OK` with `{"tracks":[{"id","nameBg","nameEn"}]}`, ordered by `nameBg` and then `id`.
- Responses set `Cache-Control: no-store`. Errors include `400 validation_failed`, `401 not_logged_in`, `403 forbidden`, `413 payload_too_large`, and `500 internal_error`.

### `POST /api/admin/tracks`

- Requires an admin or master admin session cookie and an `Origin` header matching `BETTER_AUTH_URL`. Send no query parameters.
- Send JSON with `nameBg` (1–60 characters after trimming) and optional `nameEn` (1–60 characters after trimming, or `null`).
- Returns `201 Created` with `{"track":{"id","nameBg","nameEn"}}` and records a `track` `track.create` entry in the admin log in the same transaction.
- Responses set `Cache-Control: no-store`. Errors include `400 validation_failed`, `401 not_logged_in`, `403 forbidden`, `413 payload_too_large`, and `500 internal_error`.

### `PATCH /api/admin/tracks/:id`

- Requires an admin or master admin session cookie and an `Origin` header matching `BETTER_AUTH_URL`. Send no query parameters.
- Send a nonempty JSON object with `nameBg` (1–60 characters after trimming) and/or `nameEn` (1–60 characters after trimming, or `null`).
- Returns `200 OK` with `{"track":{"id","nameBg","nameEn"}}` and records a `track` `track.update` entry in the admin log in the same transaction.
- Responses set `Cache-Control: no-store`. Errors include `400 validation_failed`, `401 not_logged_in`, `403 forbidden`, `404 not_found`, `413 payload_too_large`, and `500 internal_error`.

### `DELETE /api/admin/tracks/:id`

- Requires an admin or master admin session cookie and an `Origin` header matching `BETTER_AUTH_URL`. Send no request body or query parameters.
- Returns `204 No Content`, clears `trackId` on any teams referencing the track, and records a `track` `track.delete` entry in the admin log in the same transaction. Its `before` also holds `teamIds`, the teams it cleared.
- Responses set `Cache-Control: no-store`. Errors include `400 validation_failed`, `401 not_logged_in`, `403 forbidden`, `404 not_found`, `413 payload_too_large`, and `500 internal_error`.

## Admin mentors

All endpoints require an admin or master admin session cookie and reject query parameters. The `:id` path parameter accepts ASCII letters, digits, hyphens, and underscores. Writes require the configured site origin in the `Origin` header and commit with an admin log entry (`mentor.create`, `mentor.update`, or `mentor.delete`). Responses set `Cache-Control: no-store`. Common errors are `400 validation_failed`, `401 not_logged_in`, `403 forbidden`, `413 payload_too_large`, and `500 internal_error`.

| Field         | Rules                                                                           |
| ------------- | ------------------------------------------------------------------------------- |
| `name`        | Required on create. 2–100 Unicode code points after trimming.                   |
| `company`     | Optional. 1–100 Unicode code points after trimming, or `null`.                  |
| `expertiseBg` | Required on create. 1–200 Unicode code points after trimming.                   |
| `expertiseEn` | Optional. 1–200 Unicode code points after trimming, or `null`.                  |
| `bioBg`       | Optional. 1–1,000 Unicode code points after trimming, or `null`.                |
| `bioEn`       | Optional. 1–1,000 Unicode code points after trimming, or `null`.                |
| `contact`     | Optional. 1–200 Unicode code points after trimming, or `null`.                  |
| `photoUrl`    | Optional. Valid `https://` URL, up to 500 characters after trimming, or `null`. |

### `GET /api/admin/mentors`

- Send no request body. Returns `200 OK` with `{"mentors":[...]}`, including hidden mentors, ordered by name and ID. Each entry contains all mentor fields below plus `id` and `teamCount`, the number of assigned teams.

### `POST /api/admin/mentors`

- Send a JSON object with required `name` and `expertiseBg`. The text fields and their lengths are in the table above. Optional `photoUrl` accepts an HTTPS URL or `null`. Omitted nullable fields default to `null`.
- `maxTeams` accepts an integer from 1 to 2,147,483,647 and defaults to 1. `isVisible` accepts a boolean and defaults to `true`.
- Returns `201 Created` with `{"mentor":{...}}`, containing the stored fields and `id`.

### `PATCH /api/admin/mentors/:id`

- Send a nonempty JSON object with any of the POST fields. Omitted fields keep their values. Use `null` to clear nullable fields.
- Returns `200 OK` with the updated `{"mentor":{...}}` in the same shape as POST. An unknown mentor returns `404 not_found`. Lowering `maxTeams` below the number of assigned teams returns `409 mentor_full`.

### `DELETE /api/admin/mentors/:id`

- Send no request body. Returns `204 No Content` and clears the mentor from assigned teams. The `mentor.delete` entry's `before` also holds `teamIds`, the teams it cleared. An unknown mentor returns `404 not_found`.

## Results and leaderboard

### `GET /api/leaderboard`

- Access is public. Send no request body or query parameters.
- Returns `200 OK` with `{"published":false}` when settings are absent or publication is off. When published, returns `{"published":true,"results":[...]}` sorted by ascending `order`, then `id`. A published leaderboard without entries returns `results: []`.
- Each entry has `id`, `teamId`, `place`, `awardBg`, `awardEn`, `note`, `order`, and `team`. The nested team has only `id`, `name`, `projectTitle`, and `repoUrl`. Unset optional fields are `null`.
- Publish or unpublish with `leaderboardPublished` on `PATCH /api/admin/settings`. Responses set `Cache-Control: no-store`. Errors include `400 validation_failed`, `413 payload_too_large`, and `500 internal_error`.

### `GET /api/admin/results`, `POST /api/admin/results`, `PATCH /api/admin/results/:id`, `DELETE /api/admin/results/:id`, `PUT /api/admin/results/order`

- Requires an admin or master admin session cookie and the configured site origin in the `Origin` header for writes. No query parameters are accepted. Send no body on GET or DELETE.
- GET returns `200 OK` with `{"results":[...]}` even when publication is off, sorted by ascending `order`, then `id`. Entries have `id`, `teamId`, `place`, `awardBg`, `awardEn`, `note`, and `order`.
- POST requires an existing `teamId` and an integer `order`. Optional fields are integer `place` (at least 1), `awardBg` and `awardEn` (1–100 characters after trimming each), and `note` (1–300 characters after trimming). Integers must fit in a signed 32-bit value. Use `null` to clear an optional field. POST returns `201 Created` with `{"result":{...}}`.
- PATCH accepts one or more of the same fields, keeps omitted values, and returns `200 OK` with `{"result":{...}}`. DELETE returns `204 No Content`. Deleting a team also deletes its results.
- PUT `/api/admin/results/order` takes `{"resultIds":["…"]}`: every current result's `id` exactly once, in the new order. It numbers them `order` 1, 2, 3… and records one `leaderboard.reorder` entry (`targetType` `leaderboard`, `targetId` `results`) with `{"teamIds":[…],"resultIds":[…]}` before and after, in leaderboard order (`resultIds` tells apart the results of a team that has two), all in one transaction that blocks other result writes. Returns `204 No Content`. A list with a missing, extra, unknown or repeated id fails: a repeated id with `400 validation_failed`, the others with `409 results_changed` (a result was added or deleted since the page loaded; load the list again). Nothing changes on any error.
- Responses set `Cache-Control: no-store`. Errors include `400 validation_failed` (with `fields.teamId: "invalid"` for a nonexistent team), `401 not_logged_in`, `403 forbidden`, `404 not_found` for a nonexistent result, `409 results_changed` (PUT order only), `413 payload_too_large`, and `500 internal_error`.

## Admin sponsors

All routes require a valid database-backed session cookie for a stored admin or the verified master admin email, and return `Cache-Control: no-store`. Write routes (`POST`, `PATCH`, `DELETE`) also require an `Origin` header matching `BETTER_AUTH_URL`. No query parameters are accepted.

### `GET /api/admin/sponsors`

- Send no request body.
- Returns `200 OK` with `{"sponsors":[{"id","name","tier","logoUrl","websiteUrl","isVisible"}]}`, including hidden sponsors (`isVisible: false`), ordered by `tier` (`alpha`, `beta`, `gamma`, `partner`), then `name`, then `id`.
- Errors include `400 validation_failed`, `401 not_logged_in`, `403 forbidden`, `413 payload_too_large`, and `500 internal_error`.

### `POST /api/admin/sponsors`

- Send JSON with `name` (1–100 characters after trimming) and `tier` (`alpha`, `beta`, `gamma`, or `partner`), and optional `logoUrl`, `websiteUrl` (HTTPS URL or `null`), and `isVisible` (boolean, defaults to `true`).
- Returns `201 Created` with `{"sponsor":{...}}` and records a `sponsor.create` entry for `sponsor` in the admin log in the same transaction.
- Errors include `400 validation_failed`, `401 not_logged_in`, `403 forbidden`, `413 payload_too_large`, and `500 internal_error`.

### `PATCH /api/admin/sponsors/:id`

- Send a nonempty JSON object with any subset of `name`, `tier`, `logoUrl`, `websiteUrl`, and `isVisible`. Omitted fields keep their saved values; `null` clears `logoUrl` or `websiteUrl`.
- Returns `200 OK` with `{"sponsor":{...}}` and records a `sponsor.update` entry with `before` and `after` snapshots in the admin log in the same transaction.
- Errors include `400 validation_failed`, `401 not_logged_in`, `403 forbidden`, `404 not_found` for an unknown sponsor, `413 payload_too_large`, and `500 internal_error`.

### `DELETE /api/admin/sponsors/:id`

- Send no request body.
- Returns `204 No Content` and records a `sponsor.delete` entry with the previous sponsor as `before` and `null` as `after` in the admin log in the same transaction.
- Errors include `400 validation_failed`, `401 not_logged_in`, `403 forbidden`, `404 not_found` for an unknown sponsor, `413 payload_too_large`, and `500 internal_error`.

## Admin judges

All routes require an admin or master admin session cookie and set `Cache-Control: no-store`. Write routes (`POST`, `PATCH`, `DELETE`) require the configured site origin in the `Origin` header and record an entry in the admin log (`judge.create`, `judge.update`, or `judge.delete`) in the same transaction. No query parameters are accepted. Errors include `400 validation_failed`, `401 not_logged_in`, `403 forbidden`, `413 payload_too_large`, and `500 internal_error`.

A judge object contains `id`, `name`, `company`, `bioBg`, `bioEn`, `photoUrl`, and `isVisible`.

| Field       | Rules                                                                           |
| ----------- | ------------------------------------------------------------------------------- |
| `name`      | Required on create. 2–100 Unicode code points after trimming.                   |
| `company`   | Optional. 1–100 Unicode code points after trimming, or `null`.                  |
| `bioBg`     | Optional. 1–1,000 Unicode code points after trimming, or `null`.                |
| `bioEn`     | Optional. 1–1,000 Unicode code points after trimming, or `null`.                |
| `photoUrl`  | Optional. Valid `https://` URL, up to 500 characters after trimming, or `null`. |
| `isVisible` | Optional boolean; defaults to `true` on create.                                 |

Text fields and `photoUrl` cannot contain NUL characters or unpaired surrogates.

### `GET /api/admin/judges`

- Send no request body.
- Returns `200 OK` with `{"judges":[...]}` containing all judges, including hidden ones (`isVisible: false`), ordered by `name` then `id`.

### `POST /api/admin/judges`

- Send JSON with `name` and any optional judge fields.
- Returns `201 Created` with `{"judge":{...}}`.

### `PATCH /api/admin/judges/:id`

- The `id` path parameter uses ASCII letters, digits, hyphens, and underscores.
- Send a JSON object with at least one judge field; an empty object returns `400 validation_failed`. Omitted fields keep their saved values, and `null` clears nullable fields.
- Returns `200 OK` with `{"judge":{...}}`, or `404 not_found` for an unknown ID.

### `DELETE /api/admin/judges/:id`

- Send no request body. The `id` path parameter uses ASCII letters, digits, hyphens, and underscores.
- Returns `204 No Content`, or `404 not_found` for an unknown ID.

## Admin team management

These endpoints require an admin or master admin session cookie and the configured site origin in the `Origin` header. They accept no query parameters and set `Cache-Control: no-store`. Each successful write commits with a `team.create`, `team.update`, or `team.delete` log entry. The snapshots include the team ID, name, leader ID, member IDs, track ID, mentor ID, `stack`, `openRoles`, `targetSize`, and project fields. An absent state is `null`.

- `GET /api/admin/teams` accepts no request body and returns `200 OK` with `{"teams":[...]}`: every team in the same shape as `GET /api/teams`, ordered by `id`, but with a hidden mentor included.
- `POST /api/admin/teams` accepts `{ "name", "leaderId" }`. Names are trimmed, 3–40 characters, and unique regardless of case. The teamless user becomes the sole member and leader, even if their profile is incomplete. Their pending join requests and invitations are cancelled, and their `placedInTeamId` is set, so their inbox tells them. Returns `201 Created` with `{"team":{...}}` in the same shape as `GET /api/teams/:id`. Returns `404 not_found` for an unknown leader and `409 already_in_team` or `409 team_name_taken` for conflicts.
- `PATCH /api/admin/teams/:id` accepts a nonempty JSON object. The fields `name`, `trackId`, `projectTitle`, `projectDescription`, `repoUrl`, `websiteUrl`, `stack`, `openRoles` and `targetSize` use the same format and length rules as `PATCH /api/teams/:id`. Set `leaderId` to an existing member. Set `mentorId` to any existing mentor, including hidden mentors, or `null` to clear it. Admins can assign or replace a mentor regardless of the selection opening date. Keeping the current mentor uses no additional spot. Returns `200 OK` with `{"team":{...}}` in the same shape as `GET /api/teams/:id`. Unknown team, track, mentor or leader IDs return `404 not_found`, unlike `PATCH /api/teams/:id`, which returns `400 validation_failed` for an unknown track. An existing user outside the team returns `400 validation_failed` with `fields.leaderId` set to `invalid`, and conflicts return `409 team_name_taken` or `409 mentor_full`.
- `DELETE /api/admin/teams/:id` accepts no request body. Returns `204 No Content`, removes the team, project, results, join requests and invitations, and makes its members teamless. The `team.delete` entry's `before` also holds `results`, each with `id`, `place`, `awardBg`, `awardEn` and `order` (its place in the leaderboard order); the note stays out of it, because it is free text and can name people. Moving a user out of their solo team, or deleting their account, writes the same entry. An unknown team returns `404 not_found`.

Common errors include `400 validation_failed` for invalid or unknown input, `401 not_logged_in` for a missing or invalid session, `403 forbidden` for participants or a missing or mismatched origin, `413 payload_too_large`, and `500 internal_error`.

### Admin team membership

- `POST /api/admin/teams/:id/members` takes `{ "userId" }`, plus `"deletesTeam": true` to confirm that the move deletes the user's old team, and returns `200 OK` with `{"team":{...}}` in the same shape as `GET /api/teams/:id`. It adds a teamless user or moves them from their current team, including users with incomplete profiles. Moving a solo leader deletes their old team and its associated data, but only with `deletesTeam: true`: without it, the request is refused with `409 move_deletes_team` and `fields.teamName` holding the old team's name, and nothing changes. The server checks this against the user's team at that moment, so a list that is out of date cannot delete a team by accident. Any other value of `deletesTeam` returns `400 validation_failed`. A successful add or move cancels the user's pending join requests and invitations and sets their `placedInTeamId`, so their inbox tells them; no email is sent. An unknown team or user returns `404 not_found`. A user already on the target team gets `409 already_in_team`, a leader with other members gets `409 leader_must_transfer`, and a full target returns `409 team_full`. These are answered before `move_deletes_team`, so a move that can't happen is never confirmed first.
- `DELETE /api/admin/teams/:id/members/:userId` takes no request body. It makes the member teamless, returns `204 No Content`, and attempts to send a removal email after the change commits. An unknown team or a user outside the team returns `404 not_found`. Removing the leader returns `409 leader_must_transfer`.
- These routes use the admin team authentication, origin, query, and cache rules above. Each successful write records `team.member_add` or `team.member_remove` in the same transaction. The target is the team in the path. The before and after snapshots contain `userId` and `teamId`, with a `null` team ID when the user has no team.
