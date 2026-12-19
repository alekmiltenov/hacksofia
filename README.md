# HackSofia

[![CI](https://github.com/alekmiltenov/hacksofia/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/alekmiltenov/hacksofia/actions/workflows/ci.yml)

The website of [HackSofia 2027](https://hacksofia.com), a free, in-person hackathon in Sofia for students in grades 8–12 and university students.

## What the site does

- Sign-in with a link sent by email. Google sign-in can be turned on too.
- Profiles, and a list of people who are still looking for a team.
- Teams of 2–5: join by request, by invitation or by invite link.
- Mentors each team can pick, judges, sponsors, tracks, and each team's project with its GitHub repository.
- A leaderboard the organizers publish after the awards.
- An admin area for the organizers: people, teams, event settings, exports and visit statistics. Visits are counted without cookies and without an outside analytics service.
- English at `/`, Bulgarian at `/bg`.

## Stack

| Part     | Choice                                                             |
| -------- | ------------------------------------------------------------------ |
| Backend  | Node.js, Express, TypeScript, Zod, Prisma, PostgreSQL, Better Auth |
| Frontend | React, Vite, react-i18next                                         |
| Tests    | Vitest and Supertest against a real database                       |
| Hosting  | Render and Cloudflare                                              |

The backend is in `server/` (every endpoint is in [server/API.md](server/API.md)), the frontend in `client/`.

## Run locally

Use Node.js 24 LTS and npm. Run `npm ci` from the repository root.

Copy `.env.example` to `.env` first. Without `DATABASE_URL` the server and the migrations don't start, and without `TEST_DATABASE_URL` the tests don't. The server uses port 3000 unless you change `PORT`.

Set `BETTER_AUTH_URL` to the server's origin. Use `http://localhost:3000` for local development and the HTTPS site origin when deployed. Set `BETTER_AUTH_SECRET` to a random secret of at least 32 characters. To generate one, run `node -p "require('node:crypto').randomBytes(32).toString('base64url')"`. Set `MASTER_ADMIN_EMAIL` to the organizer's email address. Master access requires a verified account.

Start PostgreSQL, apply the development migrations, and run tests from the repository root.

```sh
docker compose up --wait db
npm run db:migrate
npm test
```

Docker creates `hacksofia` and `hacksofia_test` when it first initializes the database volume.
`npm run db:migrate` uses `DATABASE_URL`. Tests use `TEST_DATABASE_URL` and apply its migrations automatically.

- `npm run dev` starts the server in watch mode.
- `npm run build` compiles the server into `server/dist`.
- `npm start` starts the compiled server; run `npm run build` first.
- `npm test` runs the server tests.
- `npm run check` type-checks, lints, checks formatting, tests, and builds the server.
- `npm run lint` checks lint rules. `npm run format` formats files and `npm run format:check` checks formatting.

`npm ci` installs the pre-commit hook, which fixes lint and formatting issues in staged files.

Open `http://localhost:3000/api/health` to check that the server can connect to PostgreSQL. The response is documented in [server/API.md](server/API.md).

The frontend has its own dependencies; see [client/README.md](client/README.md) to develop it. Once `client/dist` exists (run `npm ci && npm run build` in `client/`), the server also serves the site at its root. Restart the server after the first build. Without it, only `/api` works.

To load-test the site with 500 virtual users, see [load-test/README.md](load-test/README.md).

## Contributing

Read [AGENTS.md](AGENTS.md) first: it has the event's rules, the code rules and how work moves through issues and pull requests. Work is tracked in GitHub issues; see the pinned roadmap issue. How a change reaches the live site is in [DEPLOY.md](DEPLOY.md).

## Security

Found a security problem? Email support@hacksofia.com instead of opening an issue, because issues are public.
