# HackSofia — website frontend

React + Vite. It works with no backend at all (it uses built-in example data). When you point it at the backend in `../server`, it uses real data.

## Run it

```bash
npm install
npm run dev        # http://localhost:5173, hot reload
npm run build      # production files go to dist/
npm run preview    # serve dist/ locally to check the build
npm run build:single  # ONE self-contained dist-single/index.html with #/ links (for previews / hosts that can't do routing)
```

Node 20+.

## Connect the backend

Copy `.env.example` to `.env`:

| `VITE_API_URL` | What happens |
|----------------|--------------|
| *(empty)*      | Example teams/people from `src/api/mockApi.js`. No backend needed. |
| `/api`         | The real backend on the same domain (how it runs in production). |

To run against the local backend:

1. Start it from the repo root (see the root `README.md`): `docker compose up db`, `npm run db:migrate`, `npm run dev`. It listens on `PORT` from the root `.env` (3000 by default).
2. In `client/.env` set `VITE_API_URL=/api` and `API_PROXY_TARGET=http://localhost:3000`. `npm run dev` then forwards `/api/*` to the backend, so the browser sees one origin and the session cookie just works.
3. To sign in, set `BETTER_AUTH_URL` in the root `.env` to this dev server's address (`http://localhost:5173`). The backend only accepts
   writes from that origin, and its sign-in emails link there. In development they are printed in the server's output, not sent.
   The bot check uses Cloudflare's always-pass test keys (`VITE_TURNSTILE_SITE_KEY` in `.env.example`).

`VITE_API_URL` is baked in at build time, so run `npm run build` again after you change it.

## The API

Every endpoint, its response shape and its error codes are in [`server/API.md`](../server/API.md). Requests send JSON with `credentials: 'include'`, so cookie sessions work.
Errors come back as `{ "error": "team_full", "message": "..." }`; `request` in `src/api/client.js` throws an `ApiError` with `status`, `code` (the stable `error` value), `message` and `fields`. Pages show `errorMessage(error.code)`, in the visitor's language (`src/i18n/README.md`).

- `src/api/hackathonApi.js` holds the calls and their paths.
- `src/api/adapters.js` is the only place that reads backend JSON: it turns teams and public profiles into the shapes the components use (the project title becomes the team's pitch, the leader is flagged and listed first). No component reads backend JSON directly.
- `src/api/mockApi.js` still uses the prototype's field names; the adapters accept those too.

## Sign-in and the session

- **Sign in** happens in the register section on the home page (`components/RegisterTicket.jsx`): an email link or
  Google, both behind Cloudflare Turnstile (`hooks/useTurnstile.js`). The email link opens `/sign-in/confirm?token=…`
  (`pages/SignInConfirmPage.jsx`), which shows the address and signs in only when the person presses the button.
  A failed return from Google lands on `/?signInError=<code>#register`; the section shows the message and drops the code.
- **Who is signed in:** `useSession()` from `hooks/useSession.jsx`, shared by the whole site:

  ```jsx
  const { user, team, joinRequests, invitations, isLoading, error, refresh, signOut, checkSignedInAs } = useSession();
  ```

  `user` is `null` when signed out, otherwise the `GET /api/me` user (`name`, `email`, `role`, `isProfileComplete`, …;
  `server/API.md`). `team` is the person's team (a `toTeam` team plus its `inviteToken`) or `null`. Call `refresh()` after
  anything that changes them (saving the profile, joining or leaving a team); it returns the new values. `signOut()`
  signs out on the server and refreshes. A button that acts for the signed-in person first awaits
  `checkSignedInAs(user.id)`: another tab may have switched accounts, and then it throws `account_changed` instead.
  When `error` is set and `user` is `null`, the session couldn't be read: show `components/SessionLoadError.jsx` instead
  of asking to sign in. Without a backend nobody is ever signed in.
- **After sign-in** people with an incomplete profile go to `/account` (`pages/AccountPage.jsx`), which says why: no team
  until the profile is complete. Its parts (`pages/account/`) are tabs on wider screens and stacked on phones: the
  profile form (rules in `profile.js`, matching `server/src/schemas/profile.ts`), the avatar editor, the inbox (pending
  invitations and join requests, counted on its tab and the nav's account link), the language (saved as `locale` for
  emails, and switches the site; the first profile save sends the site's language) and deleting the account.
- **Avatar doodles:** a person's `avatar` is a 40 × 64 grid of dots on the team page's figure (`server/API.md`,
  "Avatar doodle"). `utils/doodle.js` encodes and decodes it with the server's exact rules, `utils/figure.js` has the
  figure's outline and its plain dotted look, and `<Doodle cells={…} head? />` (`components/Doodle.jsx`) draws it as SVG
  dots in the text colour, so it follows the theme. The editor (`pages/account/AvatarEditor.jsx`) keeps unsaved work
  in `localStorage` until it's saved and asks before the page is left (`LeaveGuard.jsx`). Everywhere else a person
  appears (the team page lineup, the badge, the round `<Avatar avatar={…} />`), `doodleMask(avatar, viewBox?)` turns
  the saved string into a CSS `mask-image`, built once per person and crop; the element's background colours the dots.
  Without a valid doodle they keep the plain figure and initials.

## Creating and joining a team

- **Create:** `/teams/new` (`pages/CreateTeamPage.jsx`), linked from the teams list and the account page for people
  without a team. It checks the name like the backend (3–40 characters), then refreshes the session and opens the team.
- **Join request:** on the team page, `hooks/useJoinRequest.js` sends the request and cancels it; the pending one comes
  from `joinRequests` in `useSession()`. The panel is `pages/team/JoinRequestPanel.jsx`.
- **Invite link:** `/join/:token` (`pages/JoinPage.jsx`) joins at once and opens the team page. Signed-out visitors are
  asked to sign in; `utils/afterSignIn.js` remembers the link, and the sign-in confirm page and the return from Google go
  back to it. There the page asks "Join the team as {email}?" and joins only on the button: the next person to sign in
  in that browser may be someone else. Back to an invite page that was already shown also asks instead of joining.
- **Team tools:** `pages/team/TeamTools.jsx`, under a team page for its own people. Every tool sends its request through
  `useTeamAction.js`, which checks the account first and, after an error, loads the team again.

## Admin area

`/admin`, for organizers (`role` `admin` or `master_admin` from `GET /api/me`). The backend checks every admin request
itself; the screens only follow it.

- **Guard:** `pages/admin/AdminGuard.jsx` (in the main bundle) asks signed-out visitors to sign in, tells everyone else
  they're not allowed, and only then loads the area. The area (`pages/admin/AdminArea.jsx` and everything it imports) is
  its own chunk (`React.lazy` in `main.jsx`), so visitors never download it.
- **Layout and menu:** `AdminArea.jsx` holds the routes and `SECTIONS`, the menu (a sidebar; a MENU button on phones).
- **Calls:** `api/adminApi.js`, through the same `request` as the public calls, so errors are `ApiError`s with `code` and
  `fields` for `errorMessage()`. The CSV exports are plain links (`PARTICIPANTS_CSV_URL`, `TEAMS_CSV_URL`).
- **Dashboard:** `AdminDashboard.jsx`, the counts, the CSV downloads and the repo snapshot.
- **Settings:** `AdminSettingsPage.jsx` loads them; `SettingsForm.jsx` saves only what changed (`settingsForm.js`) and asks
  before revealing the theme or publishing the leaderboard. Dates are typed in Sofia time and sent with its offset
  (`sofiaTime.js`).
- **Participants:** `AdminParticipantsPage.jsx`, every account with its private details, on `AdminResource` with extra
  filters (`ParticipantFilters.jsx`) and no "new" button (accounts come from signing in). The edit form
  (`ParticipantFields.jsx`, `participant.js`) uses the account page's profile rules and words (`pages/account/profile.js`),
  sends only the changed fields, warns before an email change, and lets admins remove a drawing. The list stays in the
  page's state: private details are never written to `localStorage` or anywhere else in the browser.
- **Teams:** `AdminTeamsPage.jsx`, an `AdminResource` (form rules in `teamForm.js`, fields in `TeamFields.jsx`) plus the
  members dialog (`TeamMembersDialog.jsx`) and the matching view (`TeamMatching.jsx`). Member changes happen outside
  AdminResource's dialogs, so the page starts one new set of requests after each one: its `load` returns the teams from it, and the dialog and the matching view read the same answer. Adding someone who is alone in their team asks first (`MoveDeletesTeamDialog.jsx`) when the server answers `move_deletes_team`, never from a list. A `not_found` there
  (another admin deleted the team or the person) reloads too, and closes the members dialog when its team is gone. The
  Admins page reloads the same way when an account it grants or revokes was deleted.
- **Results:** `AdminResultsPage.jsx`, the leaderboard's entries, with publish and unpublish under them
  (`ResultsPublishing.jsx`). Visitors see them on `/leaderboard` (`pages/LeaderboardPage.jsx`); the nav and home page
  link there only once published; publishing or unpublishing reads the public settings again, so they follow at once.
- **Log:** `AdminLogPage.jsx`, every admin change with its before/after (`logEntries.js` reads the entries). It can hold
  private data, so it is never stored in the browser.
- **Admins:** `AdminAdminsPage.jsx` (admins and grant candidates both come from `listUsers`, by role), for the master admin only (`isMasterOnly` in `SECTIONS` hides it from others).

### Add a list section

`pages/admin/AdminResource.jsx` is the whole list page: search box, sortable `Table` with EDIT and DELETE on each row,
add/edit in a `Dialog` form that shows the server's field errors (the browser's own checks are off, since their
messages ignore the site's language), delete after a `ConfirmDialog`, toasts, reload after
each change. A `not_found` from save or delete (another admin removed it) also closes the dialog and reloads. `AdminTracksPage.jsx` is the shortest example to copy; judges, sponsors and mentors are built the same way, with the
shared pieces below.

1. If the API is `/admin/<name>` with the usual GET, POST, PATCH and DELETE, add `export const mentorsApi = contentList('mentors');` to `api/adminApi.js`.
2. Create `pages/admin/AdminMentorsPage.jsx` that renders `<AdminResource … />` with:
   - `section`: the name under `admin.<section>` in both `i18n/*.json`, which holds `title`, `description`, `caption`,
     `add`, `addTitle`, `editTitle`, `deleteTitle` and `empty`; `deleteText(item)`: the question before a delete;
   - `load`: the list call. Pass the module function itself, not a new arrow each render, or the list reloads forever;
   - `columns`: `Table` columns (EDIT and DELETE are added); `searchText(item)`: the text the search box matches;
   - `toForm(item, items)`: the form's values for an item, or the blank form when `item` is `null` (`items` is the loaded
     list, for a default that depends on it);
   - `Fields`: a component `({ values, errors, onChange(field, value) })` with one `Field` per input. `errors` is keyed
     by the API's field names, so name the form values like the API fields;
   - `dialogSize="l"` for side-by-side fields;
   - `save(values, item)`: turn the values into the request body and create (`item` null) or update;
     `remove(item)`: delete.
   - optional: `errorText(error, item)` where a failed save or delete needs more than `errorMessage(error.code)`
     (`mentor_full` on the mentors page); `canAdd={false}` when items can't be created here; `filter(item)` and
     `filters` (the controls that set it, shown under the search) for more than the search box, with
     `noMatches`. `AdminParticipantsPage.jsx` uses all of these.
   - `reorder(items)`: optional, for a list saved in an order (results): adds up and down buttons to each row and saves
     the new order. It needs `moveUp(item)` and `moveDown(item)` for the buttons' labels, and unsortable columns.
3. Add its `<Route>` in `AdminArea.jsx` and its entry in `SECTIONS`, and a test next to it (`AdminTracksPage.test.jsx` shows how).

Shared by the content pages:

- `contentList(name)` in `api/adminApi.js` (`tracksApi`, `mentorsApi`, `judgesApi`, `sponsorsApi`, `resultsApi`): `list`, `save(item, body)` and `remove(item)` for `/admin/<name>`.
- `AdminFields.jsx`: `TextField` (one line or `multiline`), `BilingualFields` (`<name>Bg` and `<name>En` side by side),
  `ImageUrlField` (with a preview), `VisibleField`, and `textValues` / `optionalValues` / `numberValue` to fill the form
  and build the body. Give a number field `inputMode="numeric"`, not `type="number"`, which reads mistyped text as empty.
- `NameCell.jsx`: the name column with the picture and the HIDDEN mark; `ImagePreview.jsx` shows the picture.

## Deploy

`npm run build`, then serve `dist/` from any static host (nginx, Netlify, Vercel, S3, or your backend's static folder).

The app uses real URLs (`/teams/rakia`), so the server must return `index.html` for unknown paths:
- **nginx:** `try_files $uri /index.html;`
- **Netlify:** already handled by `public/_redirects`. Fastest test link: drag `dist/` (or a zip of it) onto app.netlify.com/drop
- **Vercel:** this works automatically for Vite apps
- **Express:** `app.get('*', (req, res) => res.sendFile('dist/index.html'))`, placed after your API routes

## Where things are

```
src/
  config.js              ← dates, venue, tracks, sponsors, colours, and what the facts, steps, FAQ and ticker show
  i18n/                  ← the site's text in Bulgarian and English (see i18n/README.md)
  main.jsx               ← routes
  Layout.jsx             ← banner + nav + footer + colour picker around every page
  api/
    client.js            ← fetch wrapper (base URL, JSON, errors)
    hackathonApi.js      ← the backend calls + their paths
    adminApi.js          ← the admin area's calls
    teamApi.js           ← the team tools' calls (project, leave, join requests, invitations)
    adapters.js          ← backend JSON ⇄ UI shapes
    mockApi.js           ← example data used when VITE_API_URL is empty
  pages/                 ← HomePage, TeamsPage, TeamPage, CreateTeamPage, JoinPage, MentorsPage, BadgePage, LeaderboardPage, SignInConfirmPage, AccountPage, NotFoundPage
    admin/               ← the admin area (see "Admin area" above)
    team/                ← the team tools under a team page, for its members (TeamTools.jsx shows them by role), and its public project and mentor
  components/            ← one component per file, CSS next to it
    Logo/                ← the Dissolve logo as inline SVG (takes the text colour)
      Logo.jsx             <Logo variant="line" | "lineSmall" | "stack" | "mark" />
      logoData.js          letter outlines + dot masks (generated — don't hand-edit)
    EventInfo/           ← the top of the EVENT INFO band (FactsBand.jsx lays it out)
      WhenCalendar.jsx     tear-off calendar: Dec and Jan flip away to the event month (EVENT.calendar in config.js)
      WhereMap.jsx         Earth → Bulgaria → Sofia → Capital Fort zoom with pins, ends on a dot drawing of the Capital Fort tower
                           (Canvas2D + d3-geo; loops while on screen: zooms in, rests on the photo, zooms back out; follows the theme)
      whereFrame.js        draws one frame: map buffer, zoom blur, pins, venue photo
      whereMapLayer.js     draws the map layer: globe, land, Bulgaria, then Sofia's dots, roads and streets
      whereTimeline.js     camera keyframes, captions, pin and photo timing
      wherePin.js          draws one pin: fall, ripple, label
      fortPhoto.js         the closing dot drawing of the Capital Fort tower
      clamp.js             clamp a number into a range (shared by the files above)
      sofiaLayers.js       unpacks Sofia (building-density dots, main roads, streets, buildings) into shapes, once
      mapData.js           land, Bulgaria, Sofia, the streets round the venue and the photo dots (generated — don't hand-edit)
    TeamsHall.jsx        ← TEAMS on the home page: one chunky table per team, as long as the team is big;
                           filled seat = confirmed, hollow = open; full team = solid table. Hover a table for the team.
    RegisterTicket.jsx   ← the sign-up section on the home page: the email form and the Google button
    ExecuteRail.jsx      ← its slide-to-sign-up control
    SignedIn.jsx         ← its card for someone already signed in
    googleReturn.js      ← what happens when Google sends someone back: the error, the invite link, the profile step
    HowItWorks.jsx       ← the five steps (getSteps in config.js, text under `how` in i18n/*.json)
    Faq.jsx              ← the FAQ accordion in the footer (getFaq in config.js, text under `faq` in i18n/*.json)
    HalftoneHero/        ← the animated dot banner
      HalftoneHero.jsx     the banner markup, visibility and flash cycle
      useHeroAnimation.js  starts/stops the draw loop from React (resizes, visibility, theme)
      heroLoop.js          the draw loop: runs only on screen, ~30 fps on phones
      heroCanvas.js        picks WebGL or Canvas2D, sizes the canvases
      heroQuality.js       adaptive quality: steps down fast, back up slowly (wait doubles each time)
      heroPointer.js       mouse/finger/tilt steering of the swollen spot
      halftoneGrid.js      dot positions, cover layout, title gap; describes the frame both renderers draw
      webglRenderer.js     draws dots with WebGL (shaders in halftoneShaders.js)
      canvasRenderer.js    Canvas2D fallback, lighter on weak phones
      titleMask.js         keeps dots off the title (follows the logo outline)
      titleDots.js         the title's own dots: sway, breathe, and grow back to solid near the cursor/finger/tilt
                           (drawn over the static SVG; with reduced motion the SVG just stays still)
      dotGrid.js           the picture, as dot sizes (generated — don't hand-edit)
  hooks/                 ← useApi, useEventContent, useSession, useTurnstile, useTheme, useDeviceTilt, useTiltEffect (lean + light vars), useInView
  styles/global.css      ← colour/font tokens and shared layout helpers
  utils/theme.js         ← colour theme → CSS variables + hero colours
scripts/make-dot-grid.py ← turns any photo into dotGrid.js
public/                  ← static files served as-is: favicon.svg, favicon-32.png, apple-touch-icon.png,
                           icon-512.png (S mark), sponsor logos in public/sponsors/
```

## Common changes

- **Event facts with a backend:** dates, registration deadline, venue, Discord link, banner, theme, prize, tracks and sponsors come from the admin API (`server/API.md`), loaded once by `src/hooks/useEventContent.jsx`; `config.js` is then only the example data, and anything unset shows a placeholder. The drawn map still reads `config.js`.
- **Text:** every word on the site is in `src/i18n/bg.json` and `en.json`. Example data in `config.js` that differs by language has a `Bg` and an `En` field.
- **Theme and tracks:** `EVENT.themeBg` / `EVENT.themeEn` (empty shows as "THEME · TO BE REVEALED" in the facts and the strip) and `EVENT.tracks`
  (empty = hidden everywhere; fill it to bring back the form field, board column, card line and filters).
- **Dates, contact email, venue:** edit `EVENT` in `src/config.js`.
- **Event month:** `EVENT.calendar` (year + month 1–12) is the date shown on the site and the page the WHEN calendar flips to; the big year above it follows.
- **Sponsors:** edit `HEADLINE_SPONSOR`, `SPONSORS` and `PARTNERS` in `config.js`. Put logo files in `public/sponsors/`.
- **Paysafe logo:** `src/assets/sponsors/paysafe.webp` (imported in `config.js`). To swap it, replace that file; `logoFills` says whether it fills the plate or sits on white.
- **Logo:** the nav uses `lineSmall` (bigger dots, made for ~20 px), the hero title `stack`, the footer `line`; the favicon is the HS `mark`.
  The `<h1>` keeps the real name as hidden text for screen readers and search engines.
- **Colours:** `THEMES` in `config.js`. Each is `solid`, `gradient` or `mono`, and the **first one is the default**.
  `mono` is black and white only: *White on black* keeps the dark page; *Black on white* turns the whole page light. Neither flashes the hero.
  Light mode works by swapping `--black` and `--white`; every grey (`--text-2`, `--line-1`, `--surface`, …) is mixed from those two in `styles/global.css`,
  so new styles should use those variables instead of fixed hex greys. Parts that must stay dark in every theme (like the sign-up sheet) get the `always-dark` class.
  To lock in one you found in the corner pane: press **COPY FOR CONFIG** there and paste the line at the top of `THEMES`.
  How themes become CSS variables (`--accent`, `--accent-2`, `--accent-fill`, …) is in `src/utils/theme.js`. Stylesheets only use those variables.
- **Remove the colour pane:** delete `<ThemePicker />` in `src/Layout.jsx`.
- **Flash timing:** `HERO.flashEverySeconds` and `HERO.invertedForMs` in `config.js`.
- **New banner photo** (e.g. Capital Fort):
  ```bash
  pip install pillow numpy
  python3 scripts/make-dot-grid.py photo.jpg --crop 0 120 1600 760   # optional crop: left top right bottom
  ```
  This rewrites `src/components/HalftoneHero/dotGrid.js`. Use `--white 0.62` to control how much of the sky becomes empty.
  For another edition's picture, keep the current one and write a new file: `--out dotGrid.nevsky.js --focus 830`
  (`--focus` is the x, 0–1200, kept in view on phones). Then use it with `<HalftoneHero grid={NEVSKY} />`.
  Ready-made options: `dotGrid.nevsky.js` (Alexander Nevsky), `dotGrid.sofia.js` (Sveta Sofia statue) and `dotGrid.kopitoto.js` (Kopitoto TV tower on Vitosha).
- **Compare banner pictures:** open `/banners.html` while `npm run dev` runs, or `npm run build:banners` for a single file.
- **New page:**
  1. Create `src/pages/MyPage.jsx`.
  2. Add `<Route path="my-page" element={<MyPage />} />` in `src/main.jsx`.
  3. Link to it from `src/components/Nav.jsx`.
- **"My team / my badge" links:** the nav shows them from `useSession()` once someone is signed in.

## Credits

The banner halftone is traced from "National Palace of Culture, Sofia" by Deensel (Wikimedia Commons, CC BY 2.0), so keep this credit. It is `footer.photoCredit` in `i18n/*.json` and shown in the footer.

The WHERE map uses street and building data © OpenStreetMap contributors (ODbL), read from © OpenMapTiles vector tiles served by OpenFreeMap, and country outlines from Natural Earth (public domain). The closing picture of the tower is a dot version of `scripts/capital-fort.jpg`, made by `scripts/fort-photo.py`; if that image needs a credit, add it here. The map credit is `footer.mapCredit` in `i18n/*.json` and shown in the footer; keep them.
