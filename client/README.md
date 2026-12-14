# HackSofia — website frontend

React + Vite. It works with no backend at all (it uses built-in example data). When you point it at your API, it uses real data. You don't need to change anything in the backend: the backend only has to answer the five endpoints below.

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

Copy `.env.example` to `.env` and set **one** variable:

| `VITE_API_URL`               | What happens                                              |
|------------------------------|-----------------------------------------------------------|
| *(empty)*                    | Example teams/people from `src/api/mockApi.js`. No backend needed. |
| `/api`                       | Backend on the same domain (recommended, no CORS).        |
| `https://api.hacksofia.bg`   | Backend on another domain (the backend must allow CORS with credentials). |

While developing, `API_PROXY_TARGET=http://localhost:8000` makes `npm run dev` forward `/api/*` to your backend, so you don't need CORS during development.

`VITE_API_URL` is baked in at build time, so run `npm run build` again after you change it.

## The API contract

Every path is relative to `VITE_API_URL`. Requests send JSON with `credentials: 'include'`, so cookie sessions work.

| Method | Path                          | Used for                     |
|--------|-------------------------------|------------------------------|
| GET    | `/teams`                      | Team list on the home page   |
| GET    | `/teams/:id`                  | Team page                    |
| GET    | `/people/:id`                 | Hacker badge page            |
| POST   | `/teams`                      | Registration ticket          |
| POST   | `/teams/:id/join-requests`    | "Request to join" button     |

**Team**
```json
{
  "id": "rakia",
  "name": "Rakia Overflow",
  "track": "fintech",
  "pitch": "One-line idea",
  "stack": ["React", "Go"],
  "members": [{ "id": "stefan", "name": "Stefan Ivanov", "role": "Backend" }],
  "openRoles": ["Designer"],
  "size": 4
}
```
`size` (optional) = how many people the team wants in total; it sets the seats on its table on the home page.
Without it the site uses members + open roles (kept within the event's team size).

**Person**
```json
{ "id": "stefan", "name": "Stefan Ivanov", "role": "Backend", "handle": "stefan-dev",
  "bio": "Short bio", "skills": ["Go", "Postgres"], "teamId": "rakia" }
```

**POST /teams** — request body:
```json
{ "teamName": "Null Pointers", "captainName": "Ana", "email": "ana@x.bg",
  "teamSize": 4, "track": "AI", "lookingForMembers": true }
```
`track` is optional everywhere: while `EVENT.tracks` in `config.js` is empty (theme still secret) the site hides tracks and
leaves `track` out of this body. Once you fill in tracks, the form asks for one and sends it.

Response: `{ "team": <Team>, "captainId": "<person id>" }`. A bare Team also works; the first member is then used as the captain.

**POST /teams/:id/join-requests** — empty body; any 2xx response counts as success.

Errors: on any non-2xx response the page shows `message` (or `error`) from the JSON body.

### Your backend uses different names? Change one file.

`src/api/adapters.js` is the only place that reads backend JSON. Out of the box it already accepts:
- camelCase and snake_case
- common alternatives: `team_id`, `team_name`, `full_name`, `title`, `description`, `tech_stack`, `open_roles`, `github_handle`, `about`, `captain_id`, …

If a field still doesn't match, add its name to the matching `pick(...)` call. If a **path** is different, edit `PATHS` in `src/api/hackathonApi.js`. No component knows about the backend.

> Tested: the app was built against a separate fake backend that uses only snake_case names, numeric ids and extra fields. Team list, team page, badge page and registration all worked with no code changes.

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
  config.js              ← ALL text: dates, venue, prizes, tracks, sponsors, colours, facts, ticker
  main.jsx               ← routes
  Layout.jsx             ← banner + nav + footer + colour picker around every page
  api/
    client.js            ← fetch wrapper (base URL, JSON, errors)
    hackathonApi.js      ← the 5 calls + their paths
    adapters.js          ← backend JSON ⇄ UI shapes (rename fields here)
    mockApi.js           ← example data used when VITE_API_URL is empty
  pages/                 ← HomePage, TeamPage, BadgePage, NotFoundPage
  components/            ← one component per file, CSS next to it
    Logo/                ← the Dissolve logo as inline SVG (takes the text colour)
      Logo.jsx             <Logo variant="line" | "lineSmall" | "stack" | "mark" />
      logoData.js          letter outlines + dot masks (generated — don't hand-edit)
    EventInfo/           ← the top of the EVENT INFO band (FactsBand.jsx lays it out)
      WhenCalendar.jsx     tear-off calendar: Dec and Jan flip away to the event month (EVENT.calendar in config.js)
      WhereMap.jsx         Earth → Bulgaria → Sofia → Capital Fort zoom with pins, ends on a dot drawing of the Capital Fort tower
                           (Canvas2D + d3-geo; loops while on screen: zooms in, rests on the photo, zooms back out; follows the theme)
      sofiaLayers.js       unpacks Sofia (building-density dots, main roads, streets, buildings) into shapes, once
      mapData.js           land, Bulgaria, Sofia, the streets round the venue and the photo dots (generated — don't hand-edit)
    TeamsHall.jsx        ← TEAMS on the home page: one chunky table per team, as long as the team is big;
                           filled seat = confirmed, hollow = open; full team = solid table. Hover a table for the team.
    HowItWorks.jsx       ← the five steps (text in getSteps in config.js)
    Faq.jsx              ← the FAQ accordion in the footer (questions in FAQ in config.js)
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
  hooks/                 ← useApi, useEventContent, useTheme, useDeviceTilt, useTiltEffect (lean + light vars), useInView, useMyRegistration
  styles/global.css      ← colour/font tokens, buttons, shared helpers
  utils/theme.js         ← colour theme → CSS variables + hero colours
scripts/make-dot-grid.py ← turns any photo into dotGrid.js
public/                  ← static files served as-is: favicon.svg, favicon-32.png, apple-touch-icon.png,
                           icon-512.png (S mark), sponsor logos in public/sponsors/
```

## Common changes

- **Event facts with a backend:** dates, registration deadline, venue, Discord link, banner, theme, tracks and sponsors come from the admin API (`server/API.md`), loaded once by `src/hooks/useEventContent.jsx`; `config.js` is then only the example data, and anything unset shows a placeholder. The map, the footer and the FAQ still read `config.js`.
- **Theme and tracks:** `EVENT.theme` (shows as "THEME · TO BE REVEALED" in the facts and the strip) and `EVENT.tracks`
  (empty = hidden everywhere; fill it to bring back the form field, board column, card line and filters).
- **Dates, prizes, contact email, venue:** edit `EVENT` in `src/config.js` (the `[CONTACT EMAIL]` placeholder is still to fill in).
- **Calendar month:** `EVENT.calendar` (year + month 1–12) sets the page the WHEN calendar flips to; the big year above it follows.
- **Sponsors:** edit `HEADLINE_SPONSOR`, `SPONSORS` and `PARTNERS` in `config.js`. Put logo files in `public/sponsors/`.
- **Paysafe logo:** `src/assets/sponsors/paysafe.webp` (imported in `config.js`). To swap it, replace that file; `logoFills` says whether it fills the plate or sits on white.
- **Logo:** the nav uses `lineSmall` (bigger dots, made for ~20 px), the hero title `stack`, the footer `line`; the favicon is the HS `mark`.
  The `<h1>` keeps the real name as hidden text for screen readers and search engines.
- **Colours:** `THEMES` in `config.js`. Each is `solid`, `gradient` or `mono` (the code still supports `duo` and `animated: true` if you ever add them back), and the **first one is the default**.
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
- **"Your team / your badge" links:** after registering, the ids are kept in the browser (`src/hooks/useMyRegistration.js`). If you add real logins, replace that hook with a call to your "current user" endpoint. It is the only place that needs to change.

## Credits

The banner halftone is traced from "National Palace of Culture, Sofia" by Deensel (Wikimedia Commons, CC BY 2.0), so keep this credit. It is set in `PHOTO_CREDIT` in `config.js` and shown in the footer.

The WHERE map uses street and building data © OpenStreetMap contributors (ODbL), read from © OpenMapTiles vector tiles served by OpenFreeMap, and country outlines from Natural Earth (public domain). The closing picture of the tower is a dot version of `scripts/capital-fort.jpg`, made by `scripts/fort-photo.py`; if that image needs a credit, add it here. The map credit is in `MAP_CREDIT` in `config.js` and shown in the footer; keep them.
