# HackSofia

[![CI](https://github.com/alekmiltenov/hacksofia/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/alekmiltenov/hacksofia/actions/workflows/ci.yml)

Website of HackSofia 2027, a student hackathon in Sofia.

Agents and contributors: read [AGENTS.md](AGENTS.md) first. Work is tracked in GitHub issues; see the pinned roadmap issue.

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

## Deploy

One Render service serves both the API and the site. The build command in `render.production.yaml` builds the server, then runs `npm ci` and `npm run build` in `client/`. Files under `/assets/` are cached for a year and `index.html` is revalidated on every visit. The Content Security Policy allows the site's own origin, images from any `https:` host (admins enter the URLs of mentor and judge photos and sponsor logos) and Cloudflare Turnstile (`challenges.cloudflare.com` in `script-src` and `frame-src`). The fonts are served from the site itself (`client/src/styles/fonts.css`), and the map's data is bundled, so neither needs an outside host. Allow any other new external host in `server/src/app.ts`.

### Deploy a change

There is only production, https://hacksofia.com, and merging to `main` deploys nothing.

1. Check the change in the local demo (the site running on your computer), then merge it with green checks.
2. In Render, open the service and choose **Manual Deploy → Deploy a specific commit** with that commit's SHA on `main`. It builds, runs the migrations and then starts the new version.
3. Open `https://hacksofia.com/api/health` and sign in once.

If the new version is broken, deploy the last good commit the same way. The older version still runs on the newer database, because migrations only add. After a deploy that removed or renamed something, don't go back past it.

The old version keeps answering while a deploy runs, after the migrations. So a migration only adds; rename or remove a column in a later deploy, once the running version no longer uses it. If a migration fails, every later deploy stops with Prisma's error `P3009`. [Mark it as rolled back](https://www.prisma.io/docs/orm/prisma-migrate/workflows/patching-and-hotfixing) with `npm exec --workspace server -- prisma migrate resolve --rolled-back <migration>` in the service's shell on Render, fix it and deploy again.

### Set up production

Done once, on 2026-12-17. To do it again from nothing:

- [ ] Add the domain to Cloudflare and set its assigned nameservers at the registrar. Create a Turnstile widget for `hacksofia.com`: its keys are `TURNSTILE_SECRET_KEY` and `VITE_TURNSTILE_SITE_KEY`.
- [ ] Verify the sending domain in Resend. Publish Resend's SPF and DKIM records plus a DMARC policy in Cloudflare. Set `RESEND_API_KEY` to a sending key and `EMAIL_FROM` to an address on the verified domain. Use only the address, such as `notifications@example.com`: the emails add the name HackSofia, and the server refuses to start in production with anything else.
- [ ] In Render, choose **New → Blueprint**, this repository, branch `main` and the **Blueprint Path** `render.production.yaml`, then **Deploy Blueprint**. Do it only if Render has no production service or database, since it could make a second, paid copy. It creates the paid web service and a private, paid PostgreSQL in Frankfurt and runs the first deploy, of the newest `main`. Then set **Auto Sync** to **No** in the Blueprint's settings, because a synced change of the file would deploy.
- [ ] Render asks for the other values when it creates the Blueprint. Without the Turnstile and Resend ones the first deploy fails; fill them in and deploy again. Set `MASTER_ADMIN_EMAIL` to the organizer's email. `render.production.yaml` sets `BETTER_AUTH_URL` and a random `BETTER_AUTH_SECRET`. For Google sign-in, set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` and register `https://hacksofia.com/api/auth/callback/google` on the Google OAuth web client. Leave both credentials unset to disable Google sign-in. Optionally set `GITHUB_TOKEN` to a GitHub fine-grained token with read-only access to public repositories, so the repo snapshot at the submission deadline gets GitHub's higher rate limit; without it, GitHub allows 60 requests an hour, and teams past that are reported as `rate_limited`. Let the token expire after the event: with an expired one the snapshot fails for every team.
- [ ] Point a Cloudflare CNAME for the domain and one for `www`, which Render redirects, to the service's Render hostname with DNS only during [domain verification](https://render.com/docs/configure-cloudflare-dns). After Render issues the certificate, proxy the record (orange cloud) and set SSL/TLS to **Full (strict)**.
- [ ] Leave Cloudflare's **Remove visitor IP headers** transform off: the rate limits tell visitors apart by its `CF-Connecting-IP` header. Once the custom domain works, [turn off](https://render.com/docs/custom-domains) the service's `onrender.com` address, because it skips the rules of our Cloudflare zone.
- [ ] In the database's Render Recovery tab, verify [continuous point-in-time recovery](https://render.com/docs/postgresql-backups), which is automatic on paid Postgres and covers daily recovery. For a daily logical export, use **Create export** in Recovery each day and store the export securely. Render's managed logical exports are on demand.
- [ ] In GitHub repository settings, enable secret scanning with push protection, Dependabot alerts and security updates, and CodeQL default setup.
