# HackSofia — website frontend

React + Vite. Everything it shows comes from the backend in `../server`, so run both.

## Run it

1. Start the backend from the repo root (see the root `README.md`): `docker compose up db`, `npm run db:migrate`, `npm run dev`. It listens on `PORT` from the root `.env` (3000 by default).
2. In `client/`:

   ```bash
   npm install
   npm run dev        # http://localhost:5173, hot reload
   ```

   It forwards `/api/*` to `http://localhost:3000`, so the browser sees one origin and the session cookie just works. For another
   port, copy `.env.example` to `.env` and set `API_PROXY_TARGET`.
3. To sign in, set `BETTER_AUTH_URL` in the root `.env` to this dev server's address (`http://localhost:5173`). The backend only accepts
   writes from that origin, and its sign-in emails link there. In development they are printed in the server's output, not sent.
   The bot check uses Cloudflare's always-pass test keys (`VITE_TURNSTILE_SITE_KEY` in `.env.example`).
   Not in Safari: it refuses the session cookie on `http://localhost`, so nobody stays signed in there.

`npm test` runs the tests. `npm run build` puts the production files in `dist/`, which the backend serves; `npm run preview` serves them without it, forwarding `/api` as above.

## The API

Every endpoint, its response shape and its error codes are in [`server/API.md`](../server/API.md). Requests send JSON with `credentials: 'include'`, so cookie sessions work.
Errors come back as `{ "error": "team_full", "message": "..." }`; `request` in `src/api/client.js` throws an `ApiError` with `status`, `code` (the stable `error` value), `message` and `fields`. Pages show `errorMessage(error.code)`, in the visitor's language (`src/i18n/README.md`).

A read without an answer ends after 20 seconds as a `TypeError`, like a lost connection (no `code`); a change waits 45 seconds, longer than the server can take, because it may still go through after the page gives up. Nothing is retried by itself. `{ hasTimeout: false }` leaves the limit off for a call that can take minutes (the repo snapshot). An error thrown while rendering is caught by `components/ErrorBoundary.jsx` around the whole site, which offers to reload the page.

- `src/api/hackathonApi.js` holds the public and account calls and their paths; `adminApi.js` and `teamApi.js` hold the admin area's and the team tools' (see "Where things are"). All go through `request`.
- `src/api/adapters.js` turns the session, teams, public profiles, sponsors, the leaderboard and the event settings into the shapes the components use (the project title becomes the team's pitch, the leader is flagged and listed first). Mentors (and the time their selection opens), judges, tracks and everything in the admin area keep the shapes in `server/API.md`.

## Sign-in and the session

- **Sign in** happens in the register section on the home page (`components/RegisterTicket.jsx`): an email link or
  Google, both behind Cloudflare Turnstile (`hooks/useTurnstile.js`). The email link opens `/sign-in/confirm?token=…`
  (`pages/SignInConfirmPage.jsx`), which shows the address and signs in only when the person presses the button.
  A failed return from Google lands on `/?signInError=<code>#register`; the section shows the message and drops the code.
- **Who is signed in:** `useSession()` from `hooks/useSession.jsx`, shared by the whole site:

  ```jsx
  const { user, team, joinRequests, invitations, isLoading, error, refresh, signOut } = useSession();
  ```

  `user` is `null` when signed out, otherwise the `GET /api/me` user (`name`, `email`, `role`, `isProfileComplete`, …;
  `server/API.md`). `team` is the person's team (a `toTeam` team plus its `inviteToken`) or `null`. Call `refresh()` after
  anything that changes them (saving the profile, joining or leaving a team); it returns the new values. `signOut()`
  signs out on the server and refreshes.
  When `error` is set and `user` is `null`, the session couldn't be read: show `components/SessionLoadError.jsx` instead
  of asking to sign in. The session is also read again whenever the tab is shown, so it can change under a page
  that stays open (someone signs in or out in another tab, a leader accepts a request): a page must cope with that.
- **Another tab signed in as someone else:** `request` sends the id of the account the pages show with every change, and
  the server refuses it with `account_changed` when someone else is signed in by then. A `not_logged_in` for a shown account
  becomes `account_changed` too: the other tab signed out. `components/ShownAccount.jsx` hands `request` that id, and after
  a refusal reads the session again and shows the message in a toast, before `request` throws.
  A page does nothing for this, except that a form gets `key={user.id}` (or sits in something that has it), so that what
  one person typed never shows up for the next. Something without that key that shows errors itself skips
  `account_changed`, or it says the same as the toast (`useJoinRequest.js`, `JoinPage.jsx`).
- **After sign-in** people with an incomplete profile go to `/account` (`pages/AccountPage.jsx`), which says why: no team
  until the profile is complete. Its parts (`pages/account/`) are tabs on wider screens and stacked on phones: the
  profile form (rules in `profile.js`, matching `server/src/schemas/profile.ts`), the avatar editor, the inbox (pending
  invitations and join requests, counted on its tab and the nav's account link), the language (saved as `locale` for
  emails, and switches the site; the first profile save sends the site's language) and deleting the account. The form
  asks for two consents, which `toOwnForm` adds to the form that admins share: the rules and the privacy policy, until
  the person has agreed to the current `termsVersion` from the settings, and the allergies, while that field has text.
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
- **Invite link:** `/join/:token` (`pages/JoinPage.jsx`) needs no approval by the leader, but opening it sends nothing: the page
  asks "Join the team as {email}?" and joins, then opens the team page, only on the button. Signed-out visitors are
  asked to sign in, and new people to complete their profile; `utils/afterSignIn.js` remembers the link, and the sign-in
  confirm page, the return from Google and the save that completes the profile go back to it.
- **Team tools:** `pages/team/TeamTools.jsx`, under a team page for its own people. After an error, a tool
  loads the team again (`useReloadAfterError.js`).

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
- **Statistics:** `AdminStatisticsPage.jsx`, the visit counts for the last 7, 30 or 90 days (`getStatistics` in `adminApi.js`). The charts are plain HTML and CSS: `StatisticsDaysChart.jsx` (one tab stop, ← → pick a day, a hidden table for screen readers) and `StatisticsBars.jsx` (a bar per row, for groups, sources, places and sections). The numbers are approximate and the page says so.
- **Settings:** `AdminSettingsPage.jsx` loads them; `SettingsForm.jsx` saves only what changed (`settingsForm.js`) and asks
  before revealing the theme or publishing the leaderboard. Dates are typed in Sofia time and sent with its offset
  (`sofiaTime.js`).
- **Participants:** `AdminParticipantsPage.jsx`, everyone who signed up except the admins, with their private details, on
  `AdminResource` with extra filters (`ParticipantFilters.jsx`) and no "new" button (accounts come from signing in).
  `listParticipants` (`adminApi.js`) is `listUsers` without the admins: the dashboard's counts, this page and the choices on the
  Teams page all use it, so an admin is never counted, listed, or offered as a new team's leader or someone to add. The edit form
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
- **Log:** `AdminLogPage.jsx`, every admin change with its before/after (`logEntries.js` reads the entries), for the
  master admin only. It can hold private data, so it is never stored in the browser.
- **Admins:** `AdminAdminsPage.jsx` (admins and grant candidates both come from `listUsers`, which keeps the admins, by role), for the master admin only (`isMasterOnly` in `SECTIONS` hides it from others).

### Add a list section

`pages/admin/AdminResource.jsx` is the whole list page: search box, sortable `Table` with EDIT and DELETE on each row,
add/edit in a `Dialog` form that shows the server's field errors (the browser's own checks are off, since their
messages ignore the site's language), delete after a `ConfirmDialog`, toasts, reload after
each change. Moving a row up or down (`reorder`) lives in `useMoveItem.js` beside it. A `not_found` from save or delete (another admin removed it) also closes the dialog and reloads. `AdminTracksPage.jsx` is the shortest example to copy; judges, sponsors and mentors are built the same way, with the
shared pieces below.

1. If the API is `/admin/<name>` with the usual GET, POST, PATCH and DELETE, add `export const mentorsApi = contentList('mentors');` to `api/adminApi.js`. Its `save(item, body)` sends an edit with only the fields that differ from `item`, and nothing when none do, so the page's `save` passes the whole body.
2. Create `pages/admin/AdminMentorsPage.jsx` that renders `<AdminResource … />` with:
   - `section`: the name under `admin.<section>` in both `i18n/*.json`, which holds `title`, `description`, `caption`,
     `add`, `addTitle`, `editTitle`, `deleteTitle` and `empty`; `itemName(item)`: the name in each row's button labels
     ("EDIT Ana", "DELETE Ana"; the buttons show only the first word); `deleteText(item)`: the question before a delete;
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
     (`mentor_full` on the mentors page); `canAdd={false}` when items can't be created here (then no `add` and `addTitle` texts); `filter(item)` and
     `filters` (the controls that set it, shown under the search) for more than the search box, with
     `noMatches`. `AdminParticipantsPage.jsx` uses all of these.
   - `onRetry()`: optional, what TRY AGAIN runs after a failed load; by default it calls `load()` again. For a `load()`
     whose answer is already in hand, so calling it again sends no request (`AdminTeamsPage.jsx`).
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

The Express server serves the built site and the API from the same domain (see the root `README.md`).

## Where things are

```
src/
  config.js              ← event length, team size, contact email, the map's venue, colours, and what the facts, steps, FAQ and ticker show
  i18n/                  ← the site's text in Bulgarian and English (see i18n/README.md)
  main.jsx               ← routes
  Layout.jsx             ← banner + nav + footer + colour picker around every page
  api/
    client.js            ← fetch wrapper (base URL, JSON, errors)
    hackathonApi.js      ← the public and account calls + their paths
    adminApi.js          ← the admin area's calls
    teamApi.js           ← the team tools' calls (project, leave, join requests, invitations)
    adapters.js          ← backend JSON ⇄ UI shapes
  pages/                 ← HomePage, TeamsPage, TeamPage, CreateTeamPage, JoinPage, MentorsPage, BadgePage, LeaderboardPage, LegalPage, SignInConfirmPage, AccountPage, NotFoundPage
    admin/               ← the admin area (see "Admin area" above)
    account/             ← the account page's parts: profile form, avatar editor, inbox, language, delete account
    teams/               ← the teams page's people view and person card
    mentors/             ← the mentor and judge card
    team/                ← the team tools under a team page, for its members (TeamTools.jsx shows them by role), and its public project and mentor
    legal/               ← the texts of the privacy policy and the event rules, one file per language
    styleguide/          ← every part of the UI kit in every state, at /styleguide while npm run dev runs
  components/            ← one component per file, CSS next to it
    Logo/                ← the Dissolve logo as inline SVG (takes the text colour)
      Logo.jsx             <Logo variant="line" | "lineSmall" | "stack" />
      logoData.js          letter outlines + dot masks (generated — don't hand-edit)
    EventInfo/           ← the top of the EVENT INFO band (FactsBand.jsx lays it out)
      WhenCalendar.jsx     tear-off calendar: the six months before flip away to the event month (the start date in the admin settings)
      WhereMap.jsx         Earth → Bulgaria → Sofia → Capital Fort zoom with pins, ends on a dot version of the Capital Fort photo
                           (Canvas2D + d3-geo; loops while on screen: zooms in, rests on the photo, zooms back out; follows the theme)
      whereFrame.js        draws one frame: map buffer, zoom blur, pins, venue photo
      whereMapLayer.js     draws the map layer: globe, land, Bulgaria, then Sofia's dots, roads and streets
      whereTimeline.js     camera keyframes, captions, pin and photo timing
      wherePin.js          draws one pin: fall, ripple, label
      fortPhoto.js         the closing dot version of the Capital Fort photo
      clamp.js             clamp a number into a range (shared by the files above)
      sofiaLayers.js       unpacks Sofia (building-density dots, main roads, streets, buildings) into shapes, once
      mapData.js           land, Bulgaria, Sofia, the streets round the venue and the photo dots (generated — don't hand-edit)
    TeamsHall.jsx        ← TEAMS on the home page: one chunky table per team, as long as the team is big;
                           filled seat = confirmed, hollow = open; full team = solid table. Hover a table for the team.
    RegisterTicket.jsx   ← the sign-up section on the home page: the email form and the Google button
    ExecuteRail.jsx      ← its slide-to-sign-up control (the text and the markup)
    useSlideKnob.js      ← the knob's dragging, spring, vibration and measuring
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
      heroPointer.js       mouse/finger steering of the swollen spot; phone tilt rolls it like a ball
      halftoneGrid.js      dot positions, cover layout, title gap; describes the frame both renderers draw
      webglRenderer.js     draws dots with WebGL (shaders in halftoneShaders.js)
      canvasRenderer.js    Canvas2D fallback, lighter on weak phones
      titleMask.js         keeps dots off the title (follows the logo outline)
      titleDots.js         the title's own dots: sway, breathe, and grow back to solid near the cursor/finger/tilt
                           (drawn over the static SVG; with reduced motion the SVG just stays still)
      dotGrid.js           the picture, as dot sizes (generated — don't hand-edit)
  ui/                    ← the UI kit: buttons, fields, dialogs, tables (see ui/README.md)
  hooks/                 ← useApi (data, error, loading, reload), useEventContent, useSession, useJoinRequest, useTurnstile, useTheme, useDeviceTilt, useTiltEffect (lean + light vars), useInView, useHasOpened (turns true when an opening time passes), useVisitReport (seconds per section, for the admins’ statistics), useFocusAfterRemoval (where the focus goes when the pressed button disappears with its row)
  styles/global.css      ← colour/font tokens and shared layout helpers
  utils/focusClickedButtons.js ← gives a clicked button the focus in Safari too
  utils/theme.js         ← colour theme → CSS variables + hero colours
  utils/watchVisible.js  ← tells you when an element is on screen in a visible tab (hero, map, strips, tilt, slide button)
scripts/make-dot-grid.py ← turns any photo into dotGrid.js
public/                  ← static files served as-is: favicons, apple-touch-icon.png, email-logo.png (used by the emails), og-image.png (link previews), robots.txt
```

## Common changes

- **Event facts:** dates, registration deadline, venue, Discord link, banner, theme, prize, tracks and sponsors come from the admin API (`server/API.md`), loaded once by `src/hooks/useEventContent.jsx`. Anything unset shows a placeholder. The drawn map still reads `config.js`, and so does the big Paysafe card (`HEADLINE_SPONSOR`); every sponsor from the admin API shows below it.
- **Text:** every word on the site is in `src/i18n/bg.json` and `en.json`.
- **Event length, team size, contact email, the map's venue:** edit `EVENT` in `src/config.js`.
- **Logo:** the nav uses `lineSmall` (bigger dots, made for ~20 px), the hero title `stack`, the footer `line`; the favicon is the HS mark.
  The `<h1>` keeps the real name as hidden text for screen readers and search engines.
- **Link preview** (title, sentence and picture of a shared link): the tags are in `index.html`, because previews don't run the script. The picture needs an absolute address, so staging's previews show production's.
  `public/og-image.png` is a 1200 × 630 screenshot (under 300 KB) of a throwaway HTML page: the stacked logo (`LOGOS.stack`), the dot photo (`DOT_GRID`), "2027" and the two lines in the site's fonts, #0b0b0b on #f4f4f4. Make it again if the logo or the wording changes.
- **First visit on a slow phone:** `index.html` asks for the three Latin fonts and `GET /api/settings` together with the script, not after it. Vite rewrites the font addresses to the built files. A preload no page uses shows a "preloaded but not used" warning in the console, so add one only for what every page shows. The Cyrillic fonts aren't preloaded: the site opens in English. The settings address there is `/api/settings`: change it if `VITE_API_URL` is ever set. `styles/fonts.css` says how the Roboto Flex files were narrowed. The map's code downloads when the facts band is scrolled to (`FactsBand.jsx`, its place is reserved), and pictures of mentors, judges and sponsors are `loading="lazy"`.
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
  `--focus 830` sets the x (0–1200) kept in view on phones.
- **New page:**
  1. Create `src/pages/MyPage.jsx`.
  2. Add `<Route path="my-page" element={<MyPage />} />` in `src/main.jsx`.
  3. Link to it from `src/components/Nav.jsx`.
- **"My team / my badge" links:** the nav shows them from `useSession()` once someone is signed in.

## Credits

The banner halftone is traced from "National Palace of Culture, Sofia" by Deensel (Wikimedia Commons, CC BY 2.0), so keep this credit. It is `footer.photoCredit` in `i18n/*.json` and shown in the footer.

The WHERE map uses street and building data © OpenStreetMap contributors (ODbL), read from © OpenMapTiles vector tiles served by OpenFreeMap, and country outlines from Natural Earth (public domain). The closing picture of the tower is a dot version of `scripts/capital-fort.jpg`, made by `scripts/fort-photo.py`; if that image needs a credit, add it here. The map credit is `footer.mapCredit` in `i18n/*.json` and shown in the footer; keep them.
