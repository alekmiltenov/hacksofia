# HackSofia: build instructions for agents

You are working on the website of HackSofia, a student hackathon in Sofia. This file is everything you need: what the event is, what the site must do, how the code must look, and how work moves through GitHub. Read all of it before your first task, and come back to it whenever you're unsure.

---

## 0. Current scope: backend and frontend

The backend (`server/`) and the frontend (`client/`) are both tracked and in scope. Frontend work goes through issues like the backend (section 14).

- Change `client/` only for what the issue asks. Read `client/README.md` first.
- The frontend talks to the backend as JSON over `/api`, with cookie sessions and stable error codes (section 9).
- Keep `server/API.md` up to date with every endpoint: method, path, who can call it, request body, response and error codes. This file is what the frontend is built against.
- Prove backend behaviour with tests (Vitest + Supertest), not with a UI.

---

## 1. The event

- **HackSofia 2027**, first edition. Free, in person, at the Capital Fort building in Sofia.
- Planned for the last week of January or the first two weeks of February 2027 (exact dates not set).
- About 100 participants; the site must handle up to 500 users at once.
- Open to students in grades 8-12 and university students.
- Teams of 2-5. People can sign up alone and find a team on the site or on Discord. Organizers match leftovers.
- About three days: opening and theme reveal, about 48 hours of building, rest, presentation rounds, awards.
- Every team picks one mentor from a list. Mentors have no accounts.
- Judging, sponsor awards and mentoring sessions happen outside the site. The site shows results that organizers enter.
- Organizers: Alek Miltenov (master admin) and Bilyana Ivanova, plus volunteer admins.
- Headline sponsor: Paysafe, on a fixed card on the home page. The other sponsors aren't known yet; admins add them and they show below it.
- Site languages: English (default) and Bulgarian.

**Never invent event facts** (dates, prizes, sponsors, theme, room). Use admin-editable settings or clear placeholders.

---

## 2. Stack

| Layer | Choice |
| --- | --- |
| Backend | Node (LTS) + Express, TypeScript |
| Validation | Zod on every request |
| Database | PostgreSQL through Prisma (parameterized queries only) |
| Auth | Better Auth with its Prisma adapter; email sign-in links + Google |
| Email | Resend; in development, emails are logged instead of sent |
| Tests | Vitest + Supertest, against a real test database |
| Formatting | Prettier + ESLint (typescript-eslint), run before every commit (Husky + lint-staged) |
| Package manager | npm; `server/` is a workspace, `client/` has its own lockfile |
| Local database | Postgres in Docker (`docker compose up db`) |
| Hosting | Render (Frankfurt): one service, managed Postgres with daily backups |
| Edge | Cloudflare: DNS, HTTPS, DDoS protection, rate limits, Turnstile bot check |
| Frontend | React + Vite, JavaScript (JSX), react-i18next; served by Express from the same domain |

500 users at once is small: one instance is enough. Don't add caching layers, queues or microservices.

---

## 3. Code rules

**Write the simplest code that does the job.** The goal is code that a person or a cheap AI model can open and fix without knowing the rest of the project.

- Solve the task in the issue, nothing more. No features, options or config "for later".
- Plain, obvious code over clever code. If a junior developer can't follow it in one read, rewrite it.
- No abstraction until it's needed in at least three places. Repeating three lines beats a helper used once.
- No wrapper functions that only call another function.
- No unused code: variables, imports, exports, parameters, files, dependencies. Delete instead of commenting out.
- No `console.log`. Use the server's logger where it helps in production.
- No `try/catch` around everything. Catch only where you can handle the error; let the rest reach the central error handler.
- No `any`. Use real types; infer them from Zod schemas (`z.infer`) where possible.
- No new dependency unless the issue allows it.
- Removing code is a good change. Delete dead code in files you touch.
- Comments explain *why*, never *what*. A short comment is welcome for a business rule (`// Max 5 members, per the event rules`). No banners, no comments that repeat the code.

### Naming

Short, but clear to someone who has never seen the file.

| Kind | Style | Good | Bad |
| --- | --- | --- | --- |
| Variables | camelCase nouns | `team`, `members`, `maxSize` | `data`, `info`, `obj`, `temp`, `x`, `teamDataObject` |
| Booleans | `is` / `has` / `can` | `isFull`, `hasMentor` | `full`, `mentorFlag` |
| Functions | camelCase, verb first | `getTeam`, `createTeam`, `sendEmail` | `teamHandler`, `doStuff`, `processData` |
| Types | PascalCase, no prefix | `Team`, `JoinRequest` | `ITeam`, `TeamType` |
| Constants | UPPER_SNAKE for real constants | `MAX_TEAM_SIZE` | `API_RESPONSE_DATA` |
| React components | PascalCase | `TeamCard` | `TeamCardComponent` |

- Abbreviations only when universal: `id`, `url`, `db`, `req`, `res`, `env`.
- One name per concept everywhere. A team is always `team`; its head is always the **leader** (never captain, owner or admin); a member is always `member`.
- Names say what something is, not how it's built: `members`, not `membersArray`.

### Files and folders

```
hacksofia/
  client/                 React frontend (Vite)
  server/
    src/
      index.ts            starts the server
      app.ts              Express setup: middleware, routes, error handler
      routes/             one file per resource: teams.ts, me.ts, mentors.ts ...
      routes/admin/       admin routes, one file per resource
      schemas/            Zod schemas, one file per resource
      services/           business rules that more than one route needs (team-membership.ts)
      lib/                small single-purpose modules: db.ts, email.ts, errors.ts, auth.ts, logger.ts
      emails/             email templates, bg and en
    prisma/               schema.prisma and migrations
    test/                 shared test setup only; tests sit next to the code
    API.md                every endpoint, kept up to date
  .github/                CI workflow, issue and PR templates
  docker-compose.yml      local Postgres
  .env.example            every setting, placeholder values only
  README.md               what the site is, how to run and test it
  DEPLOY.md               how a change reaches the live site
```

- One clear job per file; the file name says it. `kebab-case.ts` for all backend files.
- About 200 lines max per file, about 40 per function. Past that, split by responsibility.
- No `utils.ts`, `helpers.ts`, `misc.ts`, `common.ts`. Name a file after what it does.
- No barrel files (`index.ts` that only re-exports).
- Tests next to the code: `teams.ts` and `teams.test.ts`.
- Order inside a file: imports, types, constants, main code, private helpers at the bottom.
- No new top-level folders without a reason in the issue. Keep `src/` at most about three levels deep.

---

## 4. Roles

| Role | Who | How |
| --- | --- | --- |
| Visitor | Not logged in | - |
| Participant | Anyone who signs up | Signing up |
| Admin | Organizers, volunteers | Granted by the master admin |
| Master admin | Alek | The email in env `MASTER_ADMIN_EMAIL` (set in Render, never hardcoded) |

Admins aren't participants, so they aren't in the participants list, its export or the numbers.

Inside a team a participant is a **member**, and one member is the **leader**. That's a field on the team, not a role.

Mentors, judges and sponsors have **no accounts**: they're lists admins manage.

---

## 5. Accounts and login

- **Email link:** user enters an email, gets a one-time sign-in link (15 minutes, single use). It opens a page that shows the address; the button there verifies the email and logs in, because mail scanners open links. No passwords.
- **Google:** "Continue with Google", for Gmail and Google Workspace addresses. Other addresses use the email link, because a third-party mailbox can change hands after Google verifies it.
- **One account per email:** signing in with Google and with an email link using the same email (lowercased) gives the same account.
- Store only hashes of sign-in tokens.
- Sessions: `httpOnly`, `Secure`, `SameSite=Lax` cookie, 30 days. Logout ends the session server-side.
- Sign-in emails: max 5 per email per hour; Turnstile check on the request.
- **Sign-up = first login.** A new user must complete their profile before creating or joining a team (`409 profile_incomplete` otherwise).
- **Registration deadline** (admin setting): not set means sign-ups are open. Once passed, no new accounts can be created; existing users keep full access.
- **Sign-up switch** (admin setting `signUpsOpen`, on by default): while it's off, no new accounts can be created either (`409 registration_not_open`), and the email of anyone who tries goes on a waiting list. Once sign-ups are open, admins press a button that emails everyone waiting. Existing users sign in as usual.
- **Account deletion:** users can delete their own account. A leader with other members must hand over leadership first. Deletion removes all personal data.

---

## 6. Profile

| Field | Required | Public | Rules |
| --- | --- | --- | --- |
| Name | yes | yes | 2-60 characters |
| Email | yes | no | From login; only admins can change it |
| School or university | yes | yes | 2-100 characters |
| Grade | yes | yes | `8`-`12`, or `uni1`-`uni6` |
| Skills | yes, 1+ | yes | From the fixed list below |
| GitHub username | no | yes | Valid GitHub username format |
| Bio | no | yes | Max 300 characters |
| Avatar doodle | no | yes | `v1.` dot grid, see `server/API.md`; admins can only clear it |
| T-shirt size | yes | no | XS, S, M, L, XL, XXL |
| Food allergies | no | no | Max 200 characters; saved only with a separate consent (health data) |
| Phone | yes | no | Valid phone number |
| Language | - | no | `bg` or `en`, `en` for new accounts; the first profile save sets it to the site's language. Used for emails |

- **Private fields** (email, phone, T-shirt, allergies, and what the person agreed to and when) are visible only to the user and admins. Public endpoints must never return them. Use separate public and private serializers, and test that public responses don't contain them.
- **Consent:** the profile is complete only once the person has agreed to the current version of the rules and the privacy policy (`TERMS_VERSION` in `server/src/schemas/profile.ts`). Changing the version asks everybody again; people already in a team stay in it. Admins can't agree for someone.
- **Skills** (fixed list in code, as keys the frontend translates): `frontend`, `backend`, `mobile`, `ai_ml`, `data`, `design`, `hardware`, `devops`, `gamedev`, `security`, `business`.
- A participant is **looking for a team** whenever they have no team. That's computed, not stored.

---

## 7. Teams

**Basics**

- A participant is in **at most one team**.
- Any participant without a team can create one and becomes its **leader**.
- Team names: unique (case-insensitive), 3-40 characters.
- 1-5 members. 5 is a hard limit; 1 is allowed while forming.
- Teams are public once created. There is no lock date.
- If admins created tracks, the leader can pick one; if none exist, the field isn't used.
- A team can show its `stack` (up to 10 items) and `openRoles` (up to 5), which any member can edit, and a `targetSize` (2-5), which the leader sets.

**Three ways to join**

1. **Join request:** a teamless participant asks to join. The leader accepts or declines; the participant can cancel while pending. One pending request per participant per team.
2. **Invitation:** the leader invites a specific teamless participant. They accept or decline; the leader can cancel while pending.
3. **Invite link:** each team has a secret invite token. A logged-in teamless participant who uses it joins without the leader's approval, but the page first asks "Join the team as …?" and joins only on the button. The leader can reset it, which invalidates the old one.

**Rules for all three**

- Joining fails if the team has 5 members (`409 team_full`) or the participant already has a team (`409 already_in_team`).
- Check and join **inside one database transaction**, so two people can't take the last spot at once.
- On joining, all the participant's other pending requests and invitations are cancelled.

**Changes**

- A member can leave any time.
- The leader can rename the team, set the track, remove members, hand leadership to another member, reset the invite link, pick the mentor, and delete the team.
- The leader can't leave while others remain (`409 leader_must_transfer`). If the leader is alone, leaving deletes the team.
- Deleting a team deletes its project, its leaderboard results and pending requests/invitations; members become teamless.
- The team's leader must always be one of its members.

**Teams under 2:** admins match people from the admin area (section 9).

---

## 8. Mentors, projects, leaderboard

### Mentors

Admin-managed entries: name, company/role (optional), expertise (bg required, en optional), bio (optional, bg/en), contact/availability text (optional, for example "Discord: @name, evenings"), photo URL (optional), `maxTeams` (default 1), visible.

- A team has **at most one** mentor.
- Mentor selection opens at the admin-set `mentorSelectionOpensAt`. Not set or in the future means no one can pick (`409 mentor_selection_closed`).
- When open, the **leader** picks a visible mentor with a free spot. First come, first served, in a transaction (`409 mentor_full`).
- Mentors don't accept or decline.
- Once picked, the team **can't change** it (`409 mentor_already_chosen`). Only admins can change or remove it.

### Projects

One per team, shown on the team page.

| Field | Rules |
| --- | --- |
| Title | max 80 characters |
| Description | max 2,000 characters, plain text |
| GitHub repo | `https://github.com/<owner>/<repo>` (public repo) |
| Website | optional, `https://` link |

- All optional in the API; organizers chase missing ones. Admins can list teams missing fields.
- **Any member** can edit the project.
- Public as soon as entered.

**Repo snapshot:** at the admin-set `submissionDeadline`, the server records each team's last commit before the deadline via the GitHub API (`snapshotSha`, `snapshotAt`). Admins can also trigger it manually. Repos can't be truly locked; the snapshot is what judges look at.

### Leaderboard

- Admins enter results: team, place (optional), award name (bg, en optional), note/score (optional), display order.
- Hidden until an admin publishes it; admins can unpublish, edit and republish.

---

## 9. API

All under `/api`. JSON in and out, camelCase fields. Lists return everything (no pagination; the data is small).

**Errors** always look like this, with a stable code the frontend can translate:

```json
{ "error": "team_full", "message": "This team already has 5 members." }
```

- `400 validation_failed` (add `fields`: `{ "name": "too_short" }`), `401 not_logged_in`, `403 forbidden`, `404 not_found`, `409` for rule conflicts (codes above), `429 too_many_requests`.
- Never leak stack traces or database errors.

**Two-language content:** admin-written text is returned as both fields (`descriptionBg`, `descriptionEn`). The frontend picks one and falls back to Bulgarian.

### Endpoints

The paths for signing in and out are in `server/API.md`.

**Me**
- `GET /api/me`: current user with private fields, their team, and their pending requests and invitations. Returns `{ "user": null }` when logged out.
- `PATCH /api/me`: update own profile.
- `DELETE /api/me`: delete own account.

**Public**
- `GET /api/settings`: public event info and banner; theme only once revealed.
- `GET /api/teams`, `GET /api/teams/:id`: teams with members (public fields), mentor, project.
- `GET /api/people/:id`: public profile.
- `GET /api/people?lookingForTeam=true`: teamless participants with a complete profile, without admins.
- `GET /api/mentors` (with each mentor's free spots), `GET /api/judges`, `GET /api/sponsors`, `GET /api/tracks`.
- `GET /api/leaderboard`: results once published, else `{ "published": false }`.
- `POST /api/visits`: the site's own visit report (section on screen, seconds, where the visitor came from).

**Teams** (logged in)
- `POST /api/teams`: create; caller becomes leader.
- `PATCH /api/teams/:id`: leader: name, track, `targetSize`. Any member: project fields, `stack`, `openRoles`.
- `DELETE /api/teams/:id`: leader.
- `POST /api/teams/:id/leave`: member.
- `DELETE /api/teams/:id/members/:userId`: leader removes a member.
- `POST /api/teams/:id/leader`: leader hands over (`{ userId }`).
- `POST /api/teams/:id/mentor`: leader picks (`{ mentorId }`).
- `POST /api/teams/:id/invite-link/reset`: leader. The current link is included in the team data for members only.
- `POST /api/join/:token`: join through an invite link.

**Join requests and invitations** (logged in)
- `POST /api/teams/:id/join-requests`: teamless participant.
- `GET /api/teams/:id/join-requests`: leader sees pending ones.
- `POST /api/join-requests/:id/accept` and `/decline`: leader. `/cancel`: the requester.
- `POST /api/teams/:id/invitations`: leader invites (`{ userId }`).
- `GET /api/teams/:id/invitations`: leader sees pending ones.
- `POST /api/invitations/:id/accept` and `/decline`: the invitee. `/cancel`: the leader.

**Admin** (admin only; every change written to the admin log)
- `GET`/`PATCH /api/admin/settings`: event info, dates, location, Discord link, `signUpsOpen`, registration deadline, mentor selection date, submission deadline, theme (bg/en), `themeRevealed`, banner (bg/en; empty = no banner), `leaderboardPublished`, `prizeEuros` (whole euros, starts at 1000; empty = no prize).
- `GET /api/admin/users`, `PATCH`/`DELETE /api/admin/users/:id`: all fields, including private ones and email.
- `GET`/`POST`/`PATCH`/`DELETE /api/admin/teams[/:id]`, plus `POST /api/admin/teams/:id/members` (`{ userId }`, moves the user from their current team; a leader with other members must hand over first, and `deletesTeam: true` confirms a move that deletes their solo team), `DELETE /api/admin/teams/:id/members/:userId`, leader and mentor changes through `PATCH`.
- `GET /api/admin/teams/incomplete`: teams with 1 member or missing project fields, and teamless participants.
- CRUD `/api/admin/mentors`, `/api/admin/judges`, `/api/admin/sponsors`, `/api/admin/tracks`, `/api/admin/results`. `PUT /api/admin/results/order` sets the order of all results at once.
- `GET /api/admin/export/participants.csv` and `/teams.csv`.
- `GET /api/admin/waiting-emails` (how many people wait for sign-ups to open), `POST /api/admin/waiting-emails/send` (email them that registration is open).
- `GET /api/admin/statistics?days=7|30|90`: visitors, sources, places, time per section and sign-ups.
- `POST /api/admin/snapshot`: run the repo snapshot by hand, once the deadline has passed.
- **Master only:** `GET /api/admin/log`, `GET /api/admin/admins`, `POST /api/admin/admins` (`{ userId }`), `DELETE /api/admin/admins/:userId`. The master admin can't be demoted or deleted. Only the master admin can change an admin's email or delete an admin's account in the admin area.

### Permissions summary

| Action | Visitor | Participant | Member | Leader | Admin |
| --- | --- | --- | --- | --- | --- |
| Read public data | yes | yes | yes | yes | yes |
| Sign up (before deadline) | yes | - | - | - | - |
| Edit own profile / delete own account | - | yes | yes | yes | anyone's (an admin's email and account: master only) |
| See private fields | - | own | own | own | all |
| Create team, request to join, accept invitation / use invite link | - | if teamless | - | - | yes |
| Accept/decline requests, invite, reset link | - | - | - | yes | - (admins add people directly) |
| Edit project | - | - | yes | yes | yes |
| Rename, set track, remove members, hand over, delete team | - | - | - | yes | yes |
| Pick mentor (once, when open) | - | - | - | yes | any time |
| Leave team | - | - | yes | if alone | - |
| Admin area | - | - | - | - | yes |
| Read the admin log | - | - | - | - | master only |
| Grant/remove admin | - | - | - | - | master only |

Permissions are always checked on the server. Hiding something in a UI is never the protection.

---

## 10. Emails

In the user's language (`bg`/`en`), templates in `server/src/emails/`. The sign-in email uses the language of the page that asked for it.

| When | To |
| --- | --- |
| Sign-in link requested | the user |
| Registration open (an admin presses the button) | everyone on the waiting list |
| Join request received | the leader |
| Join request accepted / declined | the requester |
| Invitation received | the invitee |
| Invitation accepted / declined | the leader |
| Removed from a team (not when an admin moves them to another) | the removed member |

Someone an admin puts in a team gets a notice in the inbox on the site, not an email.

Not now: other admin announcement emails.

---

## 11. Data model

- **User:** id, email (unique), name, school, grade, skills[], github?, bio?, avatar? (avatar doodle, `v1.` dot grid, see `server/API.md`), tshirtSize, allergies?, phone, termsVersion?, termsAcceptedAt?, allergiesConsentAt?, locale, role (`participant` / `admin`), teamId?, placedInTeamId? (the team an admin put them in, until they dismiss the notice), createdAt
- **Team:** id, name (unique, case-insensitive), leaderId, mentorId?, trackId?, projectTitle?, projectDescription?, repoUrl?, websiteUrl?, stack[], openRoles[], targetSize?, inviteToken, snapshotSha?, snapshotRepoUrl?, snapshotAt?, createdAt
- **JoinRequest:** id, userId, teamId, status (`pending` / `accepted` / `declined` / `cancelled`), createdAt
- **Invitation:** id, teamId, userId, status (same), createdAt
- **Mentor:** id, name, company?, expertiseBg, expertiseEn?, bioBg?, bioEn?, contact?, photoUrl?, maxTeams (default 1), isVisible
- **Judge:** id, name, company?, bioBg?, bioEn?, photoUrl?, isVisible
- **Sponsor:** id, name, tier (`alpha` / `beta` / `gamma` / `partner`), logoUrl?, websiteUrl?, isVisible
- **Track:** id, nameBg, nameEn?
- **Result:** id, teamId, place?, awardBg?, awardEn?, note?, order
- **Settings:** a single row with everything in the admin settings endpoint
- **AdminLog:** id, adminId, action, targetType, targetId, before (JSON), after (JSON), createdAt
- **WaitingEmail:** email, locale, createdAt. Deleted once the email is sent or the person has an account
- **Visit:** day, visitorHash, source, country?, city?, isOnPhone, hasInteracted, hasSignedUp. One row per visitor per day
- **SectionTime:** day, visitorHash, section, seconds
- **SnapshotRun:** deadline, claimedAt, finishedAt?
- Plus the auth library's tables (accounts, sessions, verification tokens)

The master admin's role comes from `MASTER_ADMIN_EMAIL` on every request, not from the database.

---

## 12. Security

- Validate every body, param and query with Zod; reject unknown fields.
- Database only through Prisma. Never build queries from strings.
- `helmet` for headers. `express-rate-limit` on sign-in, join requests, invitations and invite links (in-memory store is fine for one instance; Cloudflare adds a second layer).
- Turnstile on sign-in requests.
- Public responses never include private fields; test it.
- Never return stack traces or internal errors.
- Secrets only in environment variables (Render, GitHub). `.env` is git-ignored; `.env.example` lists every name with a placeholder. The repo is **public**: assume everything committed is seen by everyone.
- The database is not publicly reachable; daily backups on.
- GitHub secret scanning with push protection, Dependabot and CodeQL turned on.
- Participants include minors (14+): store only the fields in section 6.
- Visits are counted without a cookie of their own, and no IP address, account or time of day is saved with them (`server/API.md`, "Visits"). No outside analytics service.
- Before launch: load-test with k6 at 500 virtual users.

---

## 13. Hosting and domain

- One Render web service (Frankfurt) runs Express. It serves `/api` and the built React app from the same domain (no CORS needed). The HTML of the home page also carries the main facts and the FAQ as plain text (`server/src/lib/home-page.ts`), because most AI crawlers don't run JavaScript.
- Render managed Postgres, not publicly reachable.
- Domain: added to Cloudflare (nameservers at the registrar point to Cloudflare), custom domain added in Render, DNS record proxied (orange cloud), SSL mode Full (strict). SPF, DKIM and DMARC records for the email provider.
- There is only production, https://hacksofia.com; no staging. Merging to `main` deploys nothing: Alek deploys by hand in Render (`DEPLOY.md`, "Deploy a change").
- **Migrations must be safe for the version that is still running.** It keeps answering on the changed database until the deploy is done, and one deploy can carry several merges. So a migration only adds: new tables, and new columns that are optional or have a default in the database (not only in Prisma, such as `cuid()` or `@updatedAt`), but no stricter rule (required, unique) on a column that exists. Rename or remove something only once a version that doesn't use it runs in production.

---

## 14. Workflow

Work happens through GitHub issues. Two roles: the **builder** writes code, the **reviewer** checks it. They are different models; which takes which role depends on usage limits. Never both roles on the same pull request.

### Issues

- Every piece of work is an issue. Agents may create issues.
- An issue has: a short title, the goal, acceptance criteria (a checklist), and what's out of scope.
- Big tasks are split so each issue fits one small pull request.
- Found a bug or improvement outside your issue? Open a new issue; don't fix it in the current pull request.
- Labels: `ready` → `in-progress` → `in-review` → `changes-requested` / `approved` → closed. `needs-human` means Alek must decide.

### Builder

1. Take a `ready` issue; set `in-progress`.
2. Branch: `<issue number>-<short-name>` (for example `42-join-requests`).
3. Make the smallest change that meets every acceptance criterion. Aim for under about 300 changed lines; if bigger, split the issue.
4. Add or update tests for the changed behaviour, including the permission and error cases. Every bug fix gets a test that would have caught it.
5. Update `server/API.md` if an endpoint changed.
6. Check the change in the local demo (the site running on your computer). Run `npm run check` (the server's type checks, lint, format check, tests and build). If you changed `client/`, also run `npm test` and `npm run build` there. Everything must pass.
7. Open a pull request: `Closes #<issue>`, what changed, why, how it was tested. Title: `feat: ...`, `fix: ...` or `chore: ...`.
8. Set the issue to `in-review`.
9. Answer every review comment: fix it, or push back with a short reason.

### Reviewer

Review the diff against the issue and this file. Be strict and specific; you are the last check before Alek.

- **Logic:** every acceptance criterion really met? Wrong conditions, missed edge cases (full team, already in a team, leader leaving, duplicate names, deadlines, closed mentor selection).
- **Permissions:** can someone do something they shouldn't? Are private fields leaking?
- **Errors:** unhandled failures, wrong status codes or error codes, missing validation, race conditions outside transactions.
- **Security:** unvalidated input, queries from strings, secrets in code.
- **Unnecessary code:** anything not needed for the issue, unused code, needless abstractions or wrappers, comments repeating the code, extra dependencies.
- **Readability:** unclear names, files or functions too long, code in the wrong folder, rules in this file broken.
- **Migrations:** would the version running in production still work after it (section 13)?
- **Tests and docs:** weak or missing tests; `API.md` not updated.

Mark each comment **blocker**, **should-fix** or **nit**. Point to the line, say what to change and why, suggest the fix if short. Push back on the approach if a simpler one exists. Don't rewrite the code yourself; request changes. When everything is fixed, approve and set `approved`. After three rounds without agreement, set `needs-human`.

### Merging

`main` is protected: pull request, approving review and green checks required, then a squash merge. Tell Alek before merging anything that touches sign-in, emails or the database, and wait for a yes.

### Handoff notes

Models change between sessions, so write things down. When you stop working on an issue, finished or not, comment on it:

- **Done:** what's finished
- **Next:** what remains
- **Blocked:** anything you need from a person

---

## 15. Build order

Turn these into issues in this order. Each milestone is several small issues.

1. **Setup:** npm workspaces, `server/` skeleton in TypeScript, ESLint/Prettier/Husky, Vitest + Supertest with a test database, Prisma + Docker Postgres, logger, central error handler and error format, helmet, `GET /api/health`, `.env.example`, README, CI workflow, issue and PR templates.
2. **Auth and profile:** email links, Google, account matching by email, sessions, `GET`/`PATCH`/`DELETE /api/me`, profile completion, registration deadline, master admin from env.
3. **Teams:** create, read, list, rename, leave, delete, remove member, hand over leadership, public people endpoints.
4. **Joining:** join requests, invitations, invite links, transactions, cancelling other pending items, emails.
5. **Projects:** project fields and validation.
6. **Public content:** settings, banner, theme reveal, tracks, mentors, judges, sponsors.
7. **Mentor selection:** opening date, capacity, first come first served.
8. **Admin:** users, teams, matching, incomplete list, content CRUD, admin log, CSV exports, master-only admin management.
9. **Leaderboard:** results and publishing.
10. **Deploy:** Render, Cloudflare, email DNS, k6 load test.

---

## 16. Definition of done

- [ ] every acceptance criterion in the issue is met
- [ ] `npm run check` passes, and for changes in `client/` also `npm test` and `npm run build` there
- [ ] tests cover the changed behaviour, including permission and error cases
- [ ] no unused or unnecessary code
- [ ] `server/API.md` matches the code
- [ ] the reviewer approved
- [ ] a handoff comment is on the issue

---

## 17. Not decided yet: don't build

- Parental consent on the site for participants under 18: parents sign a paper form, and on the site everyone from 14 up agrees for themselves (section 6)
- Check-in at the event (QR badges)
- How long personal data is kept after the event
- Admin announcement emails
- Mentoring session booking, judging and scoring inside the site (these stay outside the site this year)
