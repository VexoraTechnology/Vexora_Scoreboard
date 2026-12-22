# Vexora Esport · Live Tournament Scores

A real-time esports tournament platform. The organiser updates scores by hand during a match, and every spectator
sees the change instantly (no refresh). Standings update automatically, eliminated teams stay visible but dimmed.

- **Two competition formats:** head-to-head (team vs team, best-of series) and **battle royale** in three modes: **Squad** (12 squads x 4 players), **Duo** (24 duos x 2) and **Solo** (50 players), each with a live ranked leaderboard (rank, placement, kills, points, Alive / Eliminated / Winner / Disqualified, movement arrows, match timeline).
- **Public site:** cinematic home (hero, live banner with countdown, featured match, tournament carousel, podium, animated stats, sponsor marquee), live board, schedule, tournaments, mode pages `/modes/squad|duo|solo`, match pages `/match/[id]`, standings, Rules, About, Privacy, Contact, big-screen mode, skeleton and full-screen loaders, pull-to-refresh.
- **Standalone matches:** a two-step wizard (game, mode, name, then teams with logos and all their players), save as draft, publish, **go live** and end. Placement, elimination, bonus and **penalty** points (with a reason) recalculate totals and ranks live.
- **Monthly / Weekly Mania** pages (`/mania`) and a curated **Top Scores** page (`/top-scores`). Spectators only ever receive team names and logos, never player names.
- **Organiser dashboard `/admin`:** dashboard with live counters, tournaments (mode, roster, scoring table), battle matches with a **control room** (kills, eliminate, revive, placement, bonus, disqualify, finish, undo, search, spectator preview, history), head-to-head scoring panel, teams, sponsors and an inbox (contact messages, newsletter subscribers with CSV export).
- **Stack:** Next.js 16 (App Router) · TypeScript · Tailwind CSS 4 · Motion (Framer Motion) · PostgreSQL · Prisma 7 · Socket.IO (optional Redis adapter) · Zod · Vitest.

## Quick start

Requirements: Node.js 20.19+ (22 recommended) and Docker (for PostgreSQL and Redis).

```bash
docker compose up -d db redis        # PostgreSQL (with a vexora_test database) + Redis
cp .env.example .env                 # then edit .env (see below)
npm install                          # also generates the Prisma client
npm run db:deploy                    # applies the SQL migrations
npm run db:seed                      # creates or updates the organiser account
npm run dev                          # http://localhost:3000
```

In `.env` set at least:

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | PostgreSQL connection string (the default matches `docker-compose.yml`). |
| `AUTH_SECRET` | Signs organiser sessions, minimum 32 characters. Generate: `openssl rand -base64 48`. |
| `APP_URL` | Public address of the site (share links, CSRF origin check). Use your real domain in production. |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Organiser account created/updated by `npm run db:seed` (password: 12+ characters). Re-run the seed to change the password. |
| `ADMIN_NAME` | Display name of that organiser. |
| `REDIS_URL` | Optional. Enables the Redis adapter so several app instances share one live channel. |
| `UPLOAD_DIR` | Where uploaded logos are stored (mount a persistent volume in production). |
| `PORT` / `HOST` | Listen port (default 3000) and interface (default `0.0.0.0`). |

Sign in at `/admin` with the organiser account.

## Running a tournament (organiser guide)

1. **Teams** → *New team*: name, tag, region, logo (upload or link) and social links.
2. **Tournaments** → *New tournament*, then on its page **register the teams**. Standings rows are created automatically.
3. **Matches** → *New match*: pick the tournament and two registered teams, stage, format (Best of 1/3/5/custom), start time, optional Twitch/YouTube link and map names.
4. Open the match → **Start match**. In the control panel:
   - **+1 Score / -1 Score** per team, or type an exact value under *Correct score*.
   - **Team A/B wins map** ends the current map and moves to the next one. The series score is derived from finished maps.
   - **Pause / Resume**, **Select map** (map tabs), map name and stream link editor.
   - **Finish Match** asks for confirmation, records the winner and updates the standings.
   - **Undo last action** reverses the latest action, including a finished match and its standings impact. Repeat to step further back.
   - **Score history** lists every change: who, when, which map, old and new value.
5. **Tournament page → Standings:** edit any row by hand, **Eliminate** a team (it stays in the table, dimmed, below active teams), or **Recalculate** from match results. Set the tournament to *Completed* and pick a **champion** to show the crown.

## Running a battle-royale tournament

1. **Tournaments** → *New tournament*, choose **Squad / Duo / Solo** as the game mode (fixed afterwards). The default scoring table is created automatically: 1st 10, 2nd 6, 3rd 5, 4th 4, 5th 3, 6th-10th 2, 11th and below 1, plus 1 point per elimination.
2. On the tournament page add the **roster** (one by one, or *Bulk add names* for 50 solo players) and edit the **scoring table**. Scoring is editable until the first match starts and is locked afterwards.
3. **Battle matches** → *New battle match* (map, start time, optional stream). Every active participant is entered. Open it to get the **control room**.
4. **Start match**, then per participant: big **+ / -** elimination buttons, **Eliminate** (placement is derived automatically from the elimination order: the first team out finishes last, the last one standing wins), **Revive**, **Disqualify / Reinstate**, manual **Placement**, **Set kills**, **bonus** buttons. **Undo last** is always visible and walks back through every action, including a finished match.
5. **Finish match** locks the final placements (clashes are refused with a clear message). Total points = placement points + elimination points + bonus points. The tournament leaderboard adds every finished match and the live match as it stands.
6. Viewers see the same ranking instantly: rows glide to their new rank, points flip, eliminated rows fade and sink below the alive ones, and a gold sweep marks #1. Add `?screen=1` to a match URL (or use the toggle) for big-screen mode.

## Site content

- **Sponsors** (admin) feed the home marquee and About page. **Inbox** (admin) lists contact-form messages and newsletter sign-ups. Both public forms use strict validation, a honeypot field and per-address rate limiting; nothing is emailed.
- Footer social icons appear only for channels you configure: `SOCIAL_X_URL`, `SOCIAL_INSTAGRAM_URL`, `SOCIAL_YOUTUBE_URL`, `SOCIAL_TWITCH_URL`, `SOCIAL_DISCORD_URL`, `SOCIAL_FACEBOOK_URL` (https only).
- The Privacy page describes what this site does today (no analytics or ad trackers; two first-party cookies). Review it with your own legal advisor before going live, and update it if you add analytics or email sending.

## Registration Desk (companion app on Apper)

Players and team captains enter tournaments in a separate **Vexora Registration Desk**, built with the Apper app builder (React, Tailwind, mock data until you connect its database). Players self-register and track Pending / Approved / Waitlisted / Rejected; organisers review entries, get a capacity warning when approving beyond the slots, and export approved rosters as CSV.

- Set `REGISTRATION_URL` (https) in `.env` and a **Register** link appears in the header, footer, mode pages and upcoming battle-royale tournaments. Without it, nothing is shown.
- In the organiser area, open a battle-royale tournament, press **Import CSV** in the roster section and upload the desk's export (columns `team_name, tag, region, player_1, role_1 ... player_4, role_4`). Duplicate names are skipped, rows with problems are listed with their line number, and an import that would overflow the roster (12 squads, 24 duos, 50 players) is refused.
- The desk runs on demo data until its database is connected from inside Apper; connecting it is a deliberate, separate step.

## Standalone matches (two-step wizard)

1. Admin, **Matches**, **New match**: game name, mode (Solo, Duo, Squad or Custom) and match name.
2. Add each team with a logo and all its players (add and remove player rows). Everything saves as you go.
3. **Save as draft** (invisible to the public), **Publish as upcoming**, or **Go live**.
4. In the control room every team shows its players. Score with eliminations, placement, **Set bonus** and **Apply penalty** (points plus a reason; the reason is organiser-only). **Eliminate** marks a team; it keeps its points. **End match** locks placements. A penalty can still be applied afterwards.

Total = placement + elimination + bonus - penalty. Ranking is by total, then elimination points, then placement points; only disqualified teams drop to the bottom. (Matches inside a tournament keep their earlier survivors-first ordering while live.)

Placement and elimination points come from the scoring table (placement and kills, set per match; editable until it goes live). Use bonus or penalty for anything the table does not cover.

## Mania pages and Top Scores

- **Monthly / Weekly Mania:** create a page (Monthly Mania, Weekly Mania or your own type name), then add or remove qualified teams (name and logo) at any time.
- **Top Scores:** add featured players (or pick them from your rosters) with photo, kills, points, an MVP badge and notes. Reorder, show or hide, and remove.

## New routes

| Route | Who | What |
| --- | --- | --- |
| `/mania`, `/top-scores` | public | Mania tournaments with qualified teams; featured players |
| `/admin/battle/new` | organiser | New-match wizard |
| `/admin/mania`, `/admin/top-scores` | organiser | Manage both pages |
| `POST /api/admin/battle/standalone` | organiser | Create a draft match |
| `POST /api/admin/battle/:id/actions` | organiser | Now also `PUBLISH` and `SET_PENALTY` |
| `GET, POST /api/admin/mania` · `GET, PATCH, DELETE /api/admin/mania/:id` | organiser | Mania tournaments |
| `POST /api/admin/mania/:id/teams` · `PATCH, DELETE .../teams/:teamId` | organiser | Qualified teams |
| `GET, POST /api/admin/top-scores` · `PATCH, DELETE /api/admin/top-scores/:id` | organiser | Featured players |
| `POST /api/admin/top-scores/reorder` · `GET /api/admin/top-scores/players?q=` | organiser | Order; roster search |
| `GET /health` | public | Alias of `/api/health` |

## Behind a reverse proxy

Rate limits (login, contact, newsletter) key on the address the server itself determined; client-supplied `X-Forwarded-For` values are ignored. Behind one trusted proxy or load balancer set `TRUST_PROXY_HOPS=1` (2 for two hops, up to 5), otherwise every visitor looks like the proxy.

## Errors and monitoring

Uncaught request errors are written as one JSON line each to stderr by `src/instrumentation.ts` (route, digest, stack; never headers, cookies or bodies), and `unhandledRejection` / `uncaughtException` are logged by the server. Ship stderr to any log service; add a monitoring SDK in `register()` when you want one.

## How live updates work

```
organiser browser ──POST /api/admin/matches/:id/actions──▶ Next.js route (auth + validation)
                                                              │ one DB transaction, match row locked (FOR UPDATE)
                                                              │ state change + audit event + standings delta
                                                              ▼
                                                  broadcast over Socket.IO (room match:<id>, feed rooms)
                                                              ▼
spectators ◀── match:state (first) / match:patch (changes) ───┘   (read-only sockets, no client-to-server writes)
```

- One Node process serves Next.js and Socket.IO (`server/index.ts`). Every match has its own room `match:<id>`; the home/live/tournament pages join feed rooms.
- Updates carry a monotonically increasing `version`; clients ignore stale or out-of-order messages.
- A battle scoreboard is sent in full when a viewer joins, then as small **patches** (only the rows, timeline entries and fields that changed). A viewer that misses a version re-joins and gets the full state.
- If the connection drops the page shows **Reconnecting...** and, once back, re-joins the rooms and **resyncs the latest state** automatically.
- Viewers cannot send scores: there is no socket event that changes data, and every write API requires an organiser session.

## Security model

- Passwords hashed with bcrypt (cost 12); login is rate-limited and timing-equalised for unknown accounts. Five wrong passwords lock the account for 15 minutes (stored in the database; re-run `npm run admin:create` to unlock).
- Spectators never receive player data: public pages and APIs do not query players at all. Drafts and penalty reasons never leave the organiser side.
- Only the configured origin (`CORS_ORIGINS`, default `APP_URL`) can open a live connection; `http://` is redirected to `https://` in production.
- Sessions are signed JWTs in `httpOnly`, `SameSite=Lax` cookies (`Secure` whenever `APP_URL` is https). The user is re-checked in the database on every request, so deleting an organiser revokes access immediately.
- All mutating APIs verify the `Origin` header (CSRF), require `application/json`, and validate bodies with strict Zod schemas.
- `/admin` pages are protected by the Next.js proxy **and** re-checked on the server before any data is read.
- Uploads are sniffed by content (PNG/JPEG/WebP/GIF only, no SVG), the file name extension is checked, size-capped, renamed to random IDs, stored on disk or in Cloudinary (`STORAGE_DRIVER`), and local files are served with `nosniff` and a sandbox CSP.
- Stream links are parsed into a whitelist (Twitch/YouTube IDs) before being embedded. Security headers (CSP, frame, referrer, permissions) are set in `next.config.ts`.
- Score changes are append-only audit events with the organiser id; public payloads never include organiser ids or internal snapshots.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Development server (Next.js + Socket.IO, hot reload). |
| `npm run build` / `npm start` | Production build / production server. |
| `npm run typecheck` · `npm run lint` | TypeScript and ESLint checks. |
| `npm run knip` | Finds unused files, exports and dependencies (should report nothing). |
| `npm test` | Unit and component tests (no database needed). |
| `npm run test:integration` | Integration tests against PostgreSQL (`vexora_test`), see below. |
| `npm run verify` | typecheck + lint + unit tests + production build. |
| `npm run db:deploy` · `db:migrate` · `db:seed` · `db:reset` | Migrations and seed data. |
| `npm run admin:create` | Creates or updates the organiser from `ADMIN_EMAIL` / `ADMIN_PASSWORD` and clears any lock. |

### Tests

- **Unit and component tests** (168): head-to-head and battle-royale rules engines (every transition, derived placements, finish locking, undo snapshots), tournament leaderboard aggregation, standings maths and ranking, scoring ranges, prize parsing, validation, sessions, rate limiting, uploads, stream parsing, React components and the real-time hooks (with a mocked socket).
- **Integration tests** (92, one needs Redis): real PostgreSQL through the service layer and route handlers, including 25 simultaneous score clicks and 20 simultaneous eliminations with exact audit values, full 12 x 4, 24 x 2 and 50-player battle flows, undo chains, standings integrity, auth/CSRF/upload rules, and real Socket.IO servers (reconnect resync, viewers cannot write, optional Redis fan-out across two instances).

```bash
docker compose up -d db redis
npm run test:integration                                   # uses postgresql://vexora:vexora@localhost:5432/vexora_test
# include the Redis adapter test:
TEST_REDIS_URL=redis://localhost:6379 npm run test:integration          # bash / zsh
$env:TEST_REDIS_URL="redis://localhost:6379"; npm run test:integration  # PowerShell
```

The integration suite refuses to run against any database whose name does not contain `test`, because it wipes tables.

## Deployment

Step-by-step production setup (Render in Singapore, Cloudinary, CI/CD, backups, rollback and the pre-launch checklist) is in [DEPLOYMENT.md](DEPLOYMENT.md).

Socket.IO needs a persistent Node process, so deploy to a container or VM host (Render, Railway, Fly.io, a VPS, ...). Classic serverless functions are not a fit; Vercel Functions now offer WebSocket support but with maximum-duration limits, so check that before choosing it.

```bash
docker build -t vexora-esport .
docker run -p 3000:3000 -e DATABASE_URL=... -e AUTH_SECRET=... -e APP_URL=https://scores.example.com \
  -v vexora-uploads:/data/uploads vexora-esport     # applies migrations on boot, then starts the server
```

or `docker compose --profile app up --build` (set `AUTH_SECRET` first). Then create the organiser with `npm run db:seed` using `ADMIN_EMAIL` / `ADMIN_PASSWORD`.

- **Reverse proxy:** forward WebSocket upgrades. nginx example: `proxy_http_version 1.1; proxy_set_header Upgrade $http_upgrade; proxy_set_header Connection "upgrade"; proxy_set_header Host $host; proxy_read_timeout 3600s;`.
- **Several instances:** set `REDIS_URL` on every instance and enable sticky sessions at the load balancer (Socket.IO's HTTP long-polling handshake requires it).
- **Health check:** `GET /api/health` (verifies the database connection).
- Set `APP_URL` to the public https address; it is used for share links and the CSRF origin check.

## Project structure

```
prisma/            schema.prisma, SQL migrations, seed script
server/            custom server (Next.js + Socket.IO) and socket handlers
src/proxy.ts       keeps anonymous visitors out of /admin
src/app/           pages (public in (site), organiser in admin/(panel)), API routes, /media
src/components/    ui + motion primitives, battle (leaderboard, roster), match, standings, tournament, home, site chrome, admin screens
src/lib/domain/    pure rules: match state machine (reduceMatch), battle-royale engine (reduceBattle), tournament board, standings maths
src/lib/services/  database services: matches (locked transactions, undo), tournaments, teams, queries
src/lib/realtime/  event contract, broadcaster;   src/lib/client/  browser hooks and API client
tests/             unit, component and integration tests
```

## Notes

- The initial migration (`prisma/migrations/20261122000000_init`) follows Prisma's conventions and adds database CHECK constraints (distinct teams, odd `best_of`, non-negative scores, consistent elimination flags). After the first `npm run db:deploy` you can confirm there is no schema drift with `npx prisma migrate dev` (it should report that the database is in sync).
- Team names are unique. Teams with matches cannot be deleted (archive them instead); only upcoming or cancelled matches can be deleted.
- Times are stored in UTC and shown in each viewer's own time zone.
- Battle-royale tables were added by `prisma/migrations/20261128000000_battle_royale` (hand-written SQL with CHECK constraints). Battle matches live in their own `battle_*` tables, so head-to-head data is untouched.
- Prisma 7.10 with the pg adapter can print a one-line `client.query()` deprecation notice during nested writes (upstream issue prisma/prisma#29407, fixed in Prisma 8). It is harmless with pg 8; upgrade Prisma once 8 is stable.
- Load test (single Node process, no Redis, this repo's `qa` harness): 1000 viewers on one match while 40 scoring actions ran at 10 per second: 40,000 of 40,000 updates delivered, median 97 ms, 95th percentile 176 ms, slowest 348 ms. With 300 viewers and 60 actions: median 46 ms, 95th percentile 90 ms.
- `npm audit --omit=dev` reports 0 issues thanks to `overrides` for `ws` and `effect` in `package.json`; re-check after upgrading Prisma or Socket.IO.
