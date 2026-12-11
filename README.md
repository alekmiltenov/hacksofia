# HackSofia

Website of HackSofia 2027, a student hackathon in Sofia.

Agents and contributors: read [AGENTS.md](AGENTS.md) first. Work is tracked in GitHub issues; see the pinned roadmap issue.

## Run locally

Use Node.js 24 LTS and npm. Run `npm ci` from the repository root.

The server uses port 3000 by default. To configure it, copy `.env.example` to `.env` and edit the values.

- `npm run dev` starts the server in watch mode.
- `npm run build` compiles the server into `server/dist`.
- `npm start` starts the compiled server; run `npm run build` first.
- `npm test` runs the server tests.
- `npm run check` type-checks, lints, checks formatting, tests, and builds the server.
- `npm run lint` checks lint rules. `npm run format` formats files and `npm run format:check` checks formatting.

`npm ci` installs the pre-commit hook, which fixes lint and formatting issues in staged files.

Open `http://localhost:3000/api/health` to check that the server is running. The response is documented in [server/API.md](server/API.md).
