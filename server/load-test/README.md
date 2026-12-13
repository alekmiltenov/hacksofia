# Local public API load test

Install the standalone k6 CLI, Docker, and Node.js 24. Run these PowerShell
commands from the repository root.

## Start a disposable backend

Docker assigns a free loopback port to PostgreSQL 17. The SQL inserts fictional
settings, a mentor, and a team with one member so the API reads populated rows.
The auth configuration uses a placeholder origin because the scenario only
calls public routes.

```powershell
npm ci
$db = docker run --detach --rm --publish 127.0.0.1::5432 -e POSTGRES_DB=hacksofia -e POSTGRES_USER=hacksofia -e POSTGRES_PASSWORD=local_password postgres:17
do {
  docker exec $db pg_isready -h 127.0.0.1 -U hacksofia -d hacksofia
  $dbReady = $LASTEXITCODE -eq 0
  if (-not $dbReady) { Start-Sleep -Seconds 1 }
} until ($dbReady)
$dbPort = (docker port $db 5432/tcp).Split(':')[-1]
$env:DATABASE_URL = "postgresql://hacksofia:local_password@127.0.0.1:$dbPort/hacksofia"
npm exec --workspace server -- prisma migrate deploy
if ($LASTEXITCODE -ne 0) { throw "Migrations failed." }

@'
BEGIN;
INSERT INTO "Settings" ("bannerEn") VALUES ('Synthetic load-test data');
INSERT INTO "Mentor" ("id", "name", "expertiseBg", "maxTeams")
VALUES ('load-mentor', 'Sample Mentor', 'Example', 2);
INSERT INTO "user" ("id", "name", "email", "updatedAt", "school", "grade", "skills")
VALUES ('load-leader', 'Sample Member', 'load-leader@example.test', now(), 'Sample School', 'uni1', ARRAY['backend']);
INSERT INTO "Team" ("id", "name", "leaderId", "inviteToken", "mentorId")
VALUES ('load-team', 'Sample Team', 'load-leader', 'load-only-token', 'load-mentor');
UPDATE "user" SET "teamId" = 'load-team' WHERE "id" = 'load-leader';
COMMIT;
'@ | docker exec -i $db psql -v ON_ERROR_STOP=1 -U hacksofia -d hacksofia
if ($LASTEXITCODE -ne 0) { throw "Fixture import failed." }

$env:NODE_ENV = 'development'
$env:BETTER_AUTH_URL = 'http://hacksofia.example'
$env:BETTER_AUTH_SECRET = node -p "require('node:crypto').randomBytes(32).toString('base64url')"
$env:GOOGLE_CLIENT_ID = ''
$env:GOOGLE_CLIENT_SECRET = ''
$env:RESEND_API_KEY = ''
$env:TURNSTILE_SECRET_KEY = ''
npm run build

@'
import { app } from './server/dist/app.js';
const server = app.listen(0, '127.0.0.1', () => {
  console.log(`Listening on http://127.0.0.1:${server.address().port}`);
});
'@ | node --input-type=module -
```

## Run from a second terminal

Set `$baseUrl` to the origin printed by the backend. The script defaults to
`http://127.0.0.1:3000` and the smoke profile. An explicit `BASE_URL` must be
an HTTP origin on `127.0.0.1` with a port. The script sends GET requests to
`/api/settings`, `/api/teams`, and `/api/mentors` and disables redirects.

```powershell
$baseUrl = 'http://127.0.0.1:YOUR_PORT'
k6 run --no-usage-report -e "BASE_URL=$baseUrl" server/load-test/public-reads.js
k6 run --no-usage-report -e "BASE_URL=$baseUrl" -e PROFILE=capacity server/load-test/public-reads.js
```

The smoke runs one virtual user for five seconds. The capacity profile ramps to
500 virtual users over one minute, holds for two minutes, then ramps down over
30 seconds. Each iteration reads all three endpoints and pauses for one second.

In the k6 summary, `checks` shows the status and JSON shape results by endpoint.
Any failed check or HTTP request makes k6 exit nonzero. Read `http_reqs` for
request count and rate, and `http_req_duration` for latency, including p95.
Latency is reported without a pass/fail threshold. These measurements reflect
the local machine and synthetic dataset.

To run repository checks against a separate database in the same disposable
container, stop the backend with Ctrl+C and run the following in its terminal.
When finished, `docker stop` removes the disposable database container.

```powershell
docker exec $db createdb -U hacksofia hacksofia_test
$env:TEST_DATABASE_URL = "$($env:DATABASE_URL)_test"
npm run check
docker stop $db
```
