# Load test

Checks that the site holds 500 users at once. [k6](https://k6.io) runs from Docker, so there is nothing to install.

## What it does

Each virtual user is a visitor who opens a page, reads for 3–8 seconds and opens another. Every page load calls `/api/me`, `/api/settings`, `/api/sponsors` and `/api/tracks`, then one of the reads below. The real site loads those four once per visit, not on every page, so the test is heavier than real use: a worst case.

| Read                              | Share of page loads |
| --------------------------------- | ------------------- |
| `/api/teams`                      | 40%                 |
| `/api/teams/:id`                  | 30%                 |
| `/api/people?lookingForTeam=true` | 10%                 |
| `/api/mentors`                    | 10%                 |
| `/api/leaderboard`                | 10%                 |

It only reads. It never requests a sign-in link, and it doesn't download the pages or static files.

The run ramps up to 500 virtual users in 2 minutes, holds for 5 and ramps down in 1. It passes when:

- `http_req_duration` p95 is under **500 ms**: past that a page starts to feel slow.
- `http_req_failed` is under **1%**: room for a few network hiccups, not for a server that refuses requests.

## Before you run it

**Data.** The site needs at least one team, or the run stops at the start. For numbers that mean something, have about what the event will have: 100 participants, 25 teams, and some mentors, sponsors and tracks. People are only listed as looking for a team once their profile is complete, which includes the current `termsVersion`.

**Session cookies**, so `/api/me` does the work it does for a signed-in user. Without them every visitor is signed out. Sign in to the site you are testing with a normal (not admin) account, open the browser's developer tools → Application (Firefox: Storage) → Cookies, and copy the value of `__Host-better-auth.session_token`. One account is enough; for several, separate the values with commas. Put them in an environment variable, never in a file in this repository (it is public):

```sh
read -rs SESSION_COOKIES && export SESSION_COOKIES    # bash: paste, then Enter
$env:SESSION_COOKIES = Read-Host                     # PowerShell: paste, then Enter
```

Both ask for the value instead of taking it on the command line, so it doesn't end up in your shell history. PowerShell's `Read-Host` takes at most 1,022 characters; for a longer list, use bash.

A cookie signs in as that user, so sign out in the browser after the test.

## Run it

Run these from the repository root, in bash or PowerShell. In Git Bash on Windows, put `MSYS_NO_PATHCONV=1` in front.

Against staging (the full 500 users):

```sh
docker run --rm -e BASE_URL=https://STAGING_ADDRESS -e SESSION_COOKIES -v "${PWD}/load-test:/load-test:ro" grafana/k6 run /load-test/visitors.js
```

Against a local server, started with `npm run build` and `npm start` (5 users for half a minute, to check the script itself):

```sh
docker run --rm --add-host=host.docker.internal:host-gateway -e BASE_URL=http://host.docker.internal:3000 -e SESSION_COOKIES -v "${PWD}/load-test:/load-test:ro" grafana/k6 run --stage 5s:5 --stage 20s:5 --stage 5s:0 /load-test/visitors.js
```

## Read the result

- **THRESHOLDS** at the top of the summary: ✓ passed, ✗ failed. A failed threshold also makes k6 exit with code 99.
- `http_req_duration` `p(95)`: 95% of requests were faster than this. If it's too high, look at CPU, memory and database metrics in Render.
- `http_req_failed`: the share of requests with a 4xx or 5xx answer or none at all. If it's high, look at Cloudflare's Security Events (blocked or challenged requests) and then at the server's logs.
- `http_reqs`: how many requests were sent, and how many per second.

## Last result

2026-12-15, staging on its plans in `render.yaml` (server 0.5 CPU, database 0.1 CPU), with 10 teams, 25 mentors, 8 sponsors and 3 tracks.

**500 visitors for 8 minutes:**

|                         | Result                                     | Goal           |
| ----------------------- | ------------------------------------------ | -------------- |
| `http_req_failed`       | 1 of 109,886 requests                      | under 1%: ✓    |
| `http_req_duration` p95 | 3.13 s (half of the requests: 1 s or less) | under 0.5 s: ✗ |

Nothing crashed. The database is most likely the limit: `/api/teams` took 0.1 s with 200 visitors, 0.4 s with 350 and 0.8 to 2.8 s with 500, while the empty page (`/`) and `/api/health` kept answering in about 0.1 s. The event will have more data: with 100 people and 23 teams on a local copy, each page was about 10% more work for the database.

**Many people pick a mentor within one second** (a separate script):

| People | Half had an answer after | The last one after | The last one had the page back after |
| ------ | ------------------------ | ------------------ | ------------------------------------ |
| 25     | 1.8 s                    | 3.3 s              | 3.5 s                                |
| 100    | 2.3 s                    | 4.1 s              | 6.7 s                                |
| 500    | 6.1 s                    | 9.3 s              | 49.5 s                               |

Only leaders can pick, so at the event about 25 people do this. The test had only 10 teams, so 10 picks worked each time and the other answers were `mentor_already_chosen`, which is less work for the database. One of all 1,235 picks failed: Cloudflare answered with its error 520 after 40 s. With 500 people, 307 of the 2,000 requests that load the page again got no connection, and 2 health checks got no answer. Either the site or the test computer was the limit there.

## Rate limits

All 500 virtual users come from one IP address, which real users don't. Without preparation, the test can end up measuring a limiter instead of the site.

**The server (`express-rate-limit`): nothing to change.** None of the reads above is limited. The limits are on sign-in, on changes by a signed-in person (60 per minute per person) and on opening a page by its address (6000 per minute per IP), and the script does none of these.

**Cloudflare: allow the test machine.** Its rules are set in the dashboard, not in this repository. If staging is behind Cloudflare Access, also add a policy with the action **Bypass** for the test machine's IP to the staging Access application, or every request gets the Access login page and the run stops at the start.

1. Find the public IP of the machine that runs k6.
2. Add an [IP Access rule](https://developers.cloudflare.com/waf/tools/ip-access-rules/) for it with the action **Allow**. It bypasses custom rules, rate limiting rules and managed rules, and stops Bot Fight Mode from triggering.
3. An IP Access rule isn't documented to cover DDoS protection. Only if Security Events shows that the HTTP DDoS rules acted on the test, lower their sensitivity to **Essentially Off** for the run ([override parameters](https://developers.cloudflare.com/ddos-protection/managed-rulesets/http/override-parameters/)). Unless the plan is Enterprise with Advanced DDoS Protection, which can limit an override to some requests, it applies to every request to the Cloudflare zone (the whole domain). If staging and production share the zone, that is **production too**, so keep that run short.
4. After the test, straight away: delete the IP Access rule, delete the Access Bypass policy if you added one, and restore the DDoS sensitivity if you changed it.
