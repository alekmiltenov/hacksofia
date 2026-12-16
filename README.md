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

One Render service serves both the API and the site. The build command in `render.yaml` builds the server, then runs `npm ci` and `npm run build` in `client/`. Files under `/assets/` are cached for a year and `index.html` is revalidated on every visit. The Content Security Policy allows the site's own origin, images from any `https:` host (admins enter the URLs of mentor and judge photos and sponsor logos) and Cloudflare Turnstile (`challenges.cloudflare.com` in `script-src` and `frame-src`). The fonts are served from the site itself (`client/src/styles/fonts.css`), and the map's data is bundled, so neither needs an outside host. Allow any other new external host in `server/src/app.ts`.

- [ ] In Render, connect GitHub and create a [Blueprint](https://render.com/docs/infrastructure-as-code) from this repository's `main` branch. It provisions a paid Node web service and private paid PostgreSQL in Frankfurt. Leave `PORT` to Render and `TEST_DATABASE_URL` unset. Set `NODE_ENV=production` for both staging and production. Keep the staging `DATABASE_URL` supplied by the Blueprint. The Blueprint sets `NOINDEX=true` on staging so search engines skip it; never set `NOINDEX` on production.
- [ ] Fill the environment values in Render. Set `MASTER_ADMIN_EMAIL` to the organizer's email, generate a unique `BETTER_AUTH_SECRET` as shown above, and set `BETTER_AUTH_URL` to the environment's HTTPS origin (`render.production.yaml` does these two for production). For Google sign-in, set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` and register `<HTTPS origin>/api/auth/callback/google` on the Google OAuth web client. Leave both credentials unset to disable Google sign-in. Optionally set `GITHUB_TOKEN` to a GitHub fine-grained token with read-only access to public repositories, so the repo snapshot at the submission deadline gets GitHub's higher rate limit; without it, GitHub allows 60 requests an hour, and teams past that are reported as `rate_limited`. Let the token expire after the event: with an expired one the snapshot fails for every team.
- [ ] Add the domain to Cloudflare and set its assigned nameservers at the registrar. Add each custom hostname to its Render service. Point the Cloudflare CNAME (for production also one for `www`, which Render redirects) to the service's Render hostname with DNS only during [domain verification](https://render.com/docs/configure-cloudflare-dns). After Render issues the certificate, proxy the record (orange cloud) and set SSL/TLS to **Full (strict)**. Create a Turnstile widget for the deployment hostname and set `TURNSTILE_SECRET_KEY` and its site key `VITE_TURNSTILE_SITE_KEY` in Render.
- [ ] Leave Cloudflare's **Remove visitor IP headers** transform off: the rate limits tell visitors apart by its `CF-Connecting-IP` header. Once the custom domain works, [turn off](https://render.com/docs/custom-domains) the production service's `onrender.com` address, because it skips the rules of our Cloudflare zone.
- [ ] Verify the sending domain in Resend. Publish Resend's SPF and DKIM records plus a DMARC policy in Cloudflare. Set `RESEND_API_KEY` to a sending key and `EMAIL_FROM` to an address on the verified domain. Use only the address, such as `notifications@example.com`: the emails add the name HackSofia, and the server refuses to start in production with anything else.
- [ ] In each database's Render Recovery tab, verify [continuous point-in-time recovery](https://render.com/docs/postgresql-backups), which is automatic on paid Postgres and covers daily recovery. For a daily logical export, use **Create export** in Recovery each day and store the export securely. Render's managed logical exports are on demand.
- [ ] In GitHub repository settings, enable secret scanning with push protection, Dependabot alerts and security updates, and CodeQL default setup.
- [ ] Merging to `main` deploys staging and runs migrations before startup. Check `/api/health` and sign-in on staging. For production, choose **New → Blueprint** in Render, this repository, branch `main` and the **Blueprint Path** `render.production.yaml`, then **Deploy Blueprint**. Do it only if Render has no production service or database yet, since it could make a second, paid copy. It creates the service and a private database in Frankfurt, sets `BETTER_AUTH_URL` and a random `BETTER_AUTH_SECRET`, and asks for the other values. Creating it runs the first deploy, of the newest `main`, so do it when that commit is checked on staging. Then set **Auto Sync** to **No** in the Blueprint's settings, because a synced change of the file would deploy production. Its service doesn't deploy by itself: use **Manual Deploy → Deploy a specific commit** with the verified staging commit's SHA.

The old version keeps answering while a deploy runs, after the migrations. So a migration only adds; remove or rename a column in a later deploy, once no running version uses it. If a migration fails, every later deploy stops with Prisma's error `P3009`. [Mark it as rolled back](https://www.prisma.io/docs/orm/prisma-migrate/workflows/patching-and-hotfixing) with `npm exec --workspace server -- prisma migrate resolve --rolled-back <migration>` in the service's shell on Render, fix it and deploy again.
