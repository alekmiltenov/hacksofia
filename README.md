# HackSofia

[![CI](https://github.com/alekmiltenov/hacksofia/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/alekmiltenov/hacksofia/actions/workflows/ci.yml)

Website of HackSofia 2027, a student hackathon in Sofia.

Agents and contributors: read [AGENTS.md](AGENTS.md) first. Work is tracked in GitHub issues; see the pinned roadmap issue.

## Run locally

Use Node.js 24 LTS and npm. Run `npm ci` from the repository root.

The server uses port 3000 by default. To configure it, copy `.env.example` to `.env` and edit the values.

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
