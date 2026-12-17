# HackSofia — Human TODO Checklist

Everything below requires a human (accounts, legal/GDPR decisions, DNS, or pre-launch checks) and cannot be completed from backend code alone. **Never put real secrets, API keys, or passwords in this file** (the repo is public).

---

## 1. Accounts, Hosting & DNS (Production)

Full step-by-step commands and env vars are in `README.md` (Deploy section) and [issue #104](https://github.com/alekmiltenov/hacksofia/issues/104#issuecomment-7673060389).

- [x] **Render (Frankfurt):** Production's database and web service run from `render.production.yaml` since 2026-12-17.
- [ ] **Private database:** Check in the database's **Info → Networking** in Render that no outside address may connect.
- [ ] **Deploys only by hand:** Changes are checked in the local demo, merged with green checks, and then you deploy them: the steps are in `README.md` under "Deploy a change". Migrations in them are safe for the version still running (`AGENTS.md`, section 13). Check once in the production Blueprint's settings in Render that **Auto Sync** is **No**.
- [ ] **Staging leftovers:** The staging site is deleted. Delete what only it used too: its Blueprint in Render (a sync could create the paid service and database again), its Turnstile widget and its Resend key.
- [ ] **Render daily backups:** Confirm automatic daily Postgres backups are enabled on the production database.
- [x] **Environment variables in Render:** Set when production was created: `MASTER_ADMIN_EMAIL`, `RESEND_API_KEY`, `EMAIL_FROM`, `TURNSTILE_SECRET_KEY`, `VITE_TURNSTILE_SITE_KEY` (the Turnstile site key, read when the frontend is built), and (if using Google sign-in) `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET`.
- [ ] **GitHub token (before the submission deadline):** In Render, set `GITHUB_TOKEN` to a fine-grained GitHub token with **public repositories (read-only)** access, no other permissions and an expiry date after the event, so the repo snapshot gets GitHub's higher rate limit. Never give it private-repo access: the snapshot SHA is shown publicly.
- [ ] **Cloudflare:** Point domain nameservers to Cloudflare, add the custom domain in Render, proxy the DNS record (orange cloud), and set SSL/TLS mode to **Full (strict)**. Never leave dangling DNS/CNAME records pointing to deleted services (prevents subdomain takeover).
- [ ] **Cloudflare Turnstile:** Check that production's widget allows only `hacksofia.com`. The server checks the hostname on every sign-in too.
- [ ] **Cloudflare rate limiting rule:** In the domain's Cloudflare dashboard, go to **Security rules → Create rule → Rate limiting rules** and add one for paths that start with `/api/`: block an address for 10 seconds after 300 requests in 10 seconds. The free plan allows one rule, with only these two times.
- [ ] **Venue Wi-Fi, before the event:** Everyone on the venue's Wi-Fi shares one address, so Cloudflare could count the whole room as one visitor and block it. Open an IP-check page on that Wi-Fi to find the address, and add an [IP Access rule](https://developers.cloudflare.com/waf/tools/ip-access-rules/) with the action **Allow** for it.
- [ ] **Venue Wi-Fi, after the event:** Delete that rule, because the address skips Cloudflare's other rules too.
- [ ] **City in the statistics:** In the domain's Cloudflare dashboard, go to **Rules → Settings → Managed Transforms** and turn on **Add visitor location headers**. Without it the admin statistics show only the country.
- [x] **Render address off:** The service's `onrender.com` address is turned off, because it skips Cloudflare's rules.
- [ ] **Resend plan:** Every sign-in needs an email, and the [free plan](https://resend.com/docs/knowledge-base/account-quotas-and-limits) stops at 100 emails a day. Move to Pro, which has no daily limit, before registration opens, or nobody else can sign in on a busy day.
- [ ] **Waiting list:** The button that emails everyone waiting for sign-ups needs the Pro plan too: the free plan's 100 emails a day are shared with the sign-in emails.
- [ ] **Email DNS (Resend):** Add and verify **SPF**, **DKIM**, and **DMARC** records for the sending domain.
- [ ] **Google OAuth:** Configure the production OAuth consent screen and exact redirect URI (`https://<domain>/api/auth/callback/google`).
- [x] **Visitors' real addresses behind Cloudflare and Render:** Checked on staging before it was deleted ([issue #28](https://github.com/alekmiltenov/hacksofia/issues/28)).
- [x] **k6 500-user load test:** Run on 2026-12-15 on the old staging site. Nothing crashed, but on its small plans, the ones production has now, the site is too slow for 500 visitors at once. The numbers are in `load-test/README.md`.
- [ ] **Bigger database for the event:** Before the busy days, give production's Postgres the `0.5c-1g` plan: $19 a month, the smallest is $6 ([prices](https://render.com/pricing) on 2026-12-15). This is a first guess, so run the load test again right after, while sign-ups are still closed (`load-test/README.md`). Watch the CPU of the database and of the web service in Render meanwhile: if the web service is full, it needs a bigger plan too. The site is down for [a few minutes](https://render.com/docs/postgresql-creating-connecting#changing-your-compute-plan) while its database changes the plan, so do it at a quiet time.

---

## 2. Admin & Account Security

- [ ] **Enable 2FA everywhere:** Turn on 2FA (authenticator app / passkey) on:
  - Alek's & Bilyana's personal email/Google accounts (since HackSofia login is passwordless, your email/Google account _is_ your admin key)
  - Every volunteer admin's email/Google account before granting them admin
  - GitHub, Render, Cloudflare, Resend, and Google Cloud Console
- [ ] **No test accounts in production:** Before opening registration, verify the production database has no leftover test users, fake teams, or dummy results.
- [ ] **Monitoring / uptime alerts:** Set up a free uptime monitor (e.g. UptimeRobot or Better Stack) pinging `GET https://<domain>/api/health` every 5 minutes and alerting you on downtime.
- [ ] **Dependency updates:** Review and merge Dependabot security PRs in GitHub before the event.

---

## 3. Legal, GDPR & Minors (Bulgaria / EU)

Because HackSofia is in Bulgaria (EU) and accepts high-school students (grades 8–12, ages ~14–18), these must be reviewed by a human and published on the frontend before registration opens:

- [ ] **Privacy Policy (BG + EN):** Tracked in [issue #369](https://github.com/alekmiltenov/hacksofia/issues/369). The page `/privacy` exists; put the approved text in `client/src/pages/legal/PrivacyBg.jsx` and `PrivacyEn.jsx` (plain `<h2>`, `<h3>`, `<p>`, `<ul>`, `<ol>`, `<table>`, `<a>`; the files now hold a placeholder). Explain what data is collected (section 6 of `AGENTS.md`: name, email, phone, school, grade, skills, T-shirt size, food allergies, optional GitHub/bio, and the email of people who try to sign up while sign-ups are closed), why it's collected, how long it's kept, who the data controller is, how to delete an account (`DELETE /api/me`), and list the third-party processors:
  - Render (Frankfurt, EU — hosting & Postgres)
  - Cloudflare (DNS, DDoS protection, Turnstile bot check)
  - Resend (transactional emails)
  - Google (only if the user chooses "Continue with Google")
  - GitHub (the repo snapshot sends it the address of each project's repository)
  - The servers that the pictures of mentors, judges and sponsors come from (they see the IP address of every visitor who loads a picture)
- [ ] **Cookie notice (inside Privacy Policy):** Explain the strictly-necessary `__Host-better-auth.session_token` / `__Host-better-auth.state` cookies and Cloudflare Turnstile. Say that visits are counted without cookies: what is saved (source, country, city, phone or not, pressed something or not, time per section, signed up that day or not) and what is only used for a moment (IP address, browser name, session cookie) is in `server/API.md` under "Visits". Say too that on a day with a single sign-up that visit can be matched to the new account, and that Render and Cloudflare keep request logs of their own, with IP addresses. _(The site is built so that it needs no cookie banner. Ask the lawyer to confirm it. Marketing cookies or an outside analytics service would need a real consent banner.)_
- [ ] **Event Rules / Terms of Participation (BG + EN):** Tracked in [issue #369](https://github.com/alekmiltenov/hacksofia/issues/369). The page `/rules` exists; put the approved text in `client/src/pages/legal/RulesBg.jsx` and `RulesEn.jsx`. Hackathon rules, code of conduct, eligibility, intellectual property (participants own their code), and photo/video media notice.
- [ ] **Age & parental consent (minors):**
  - Under Bulgaria's Personal Data Protection Act (ЗЗЛД, art. 25в), the digital age of consent is **14** — confirm whether any 8th graders could be 13 at registration time (if so, parental consent is required for online signup).
  - For **in-person attendance** by minors (under 18), prepare the physical/signed parental consent declaration required by the venue / organizers.
- [ ] **Organizer contact details:** The contact email is already in the site footer. Add the organizer / legal entity name to the footer and the Privacy Policy.
- [ ] **Ask everybody to agree to the final texts:** When the final Privacy Policy and Event Rules go live, or either changes in an important way later, set `TERMS_VERSION` in `server/src/schemas/profile.ts` to that date. Until people agree again, they aren't in the "looking for a team" list and can't create or join a team; teams stay as they are.
- [ ] **Data retention cleanup after the event:** Set a reminder after HackSofia 2027 ends to delete/anonymize personal data (phone numbers, allergies, emails, the waiting list) you no longer have a legal basis to keep.

---

## 4. Frontend & Content Checks (Before Launch)

- [ ] **Proofread Bulgarian copy:** Read every string in `client/src/i18n/bg.json` on the site and fix anything that sounds unnatural.
- [x] **Link-scanner protection ([issue #29](https://github.com/alekmiltenov/hacksofia/issues/29)):** Build the frontend sign-in confirmation page showing the target email (closes both school mail-scanner link pre-fetching and Login CSRF).
- [ ] **A real iPhone:** Sign in and open every page on one. The site was only checked in Chrome on Windows.
- [ ] **Accessibility:** Alt text on images/sponsor logos, readable color contrast, full keyboard navigation on forms and modals.
- [ ] **No `dangerouslySetInnerHTML`, untrusted CDNs, or public source maps:** Render all user-entered text (bios, team names, project descriptions) as plain text in React, don't load third-party script CDNs (like `polyfill.io`), and keep `build.sourcemap: false` in production Vite builds.
- [ ] **Image & sponsor rights:** Only use photos, illustrations, and sponsor logos you have permission/licenses to publish.
- [ ] **Real event facts only:** Fill in real dates, venue details, Discord invite link, and banner through `/api/admin/settings` — verify no placeholder text remains.

---

## 5. SEO & AIEO (Once Production Is Live)

Being found on Google (SEO) and in the answers of ChatGPT, Gemini and the like (AIEO). The code part is [issue #499](https://github.com/alekmiltenov/hacksofia/issues/499).

- [ ] **Google Search Console:** Add `hacksofia.com` (it asks for a DNS record in Cloudflare) and send it the sitemap. It also shows how often the site comes up in searches and for which words, which the admin statistics can't know.
- [ ] **Bing Webmaster Tools:** Add the site there too. It can copy it from Search Console.
- [ ] **AI crawlers:** In Cloudflare, check that the settings for AI crawlers and bots don't block them, or AI assistants can't read the site.
- [ ] **Links from other sites:** Ask schools, universities, Paysafe, the venue, student clubs and event calendars to link to `https://hacksofia.com`.
- [ ] **Name our own links:** Add `?utm_source=` to the links on posters, in school emails and the like, for example `https://hacksofia.com/?utm_source=poster`. The admin statistics then show how many people came from each.
