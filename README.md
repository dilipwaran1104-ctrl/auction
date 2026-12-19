# Live Cricket Auction

IPL-style live player auction: an **admin control panel** (laptop) and a read-only **public broadcast display** (TV/projector), synchronised in real time. Next.js 15 · TypeScript · Tailwind 4 · PostgreSQL · Prisma 6 · Server-Sent Events.

| URL | Who | What |
|---|---|---|
| `/auction/live` | Audience (TV) | Read-only broadcast screen. `?id=<auctionId>` pins a specific auction; otherwise it shows the one flagged "Show on TV". |
| `/admin` | Admin (laptop) | Sign in, list/create auctions |
| `/admin/<auctionId>` | Admin | Control · Players · Teams · History · Settings |

## Run locally

Prerequisites: Node 20+, PostgreSQL.

```powershell
npm install
copy .env.example .env        # then fill in values (see below)
npx prisma migrate deploy     # creates tables + integrity constraints
npm run dev                   # http://localhost:3000
```

`.env`:

- `DATABASE_URL` — Postgres connection string.
- `SESSION_SECRET` — 32+ random chars.
- `ADMIN_USERNAME` and `ADMIN_PASSWORD_HASH_B64` — create with `node scripts/make-admin-hash.mjs "a long password"` and paste the printed line.
- `UPLOAD_DIR` (optional) — folder for uploaded photos/logos. Back it up and keep it persistent in production.

The development setup created in this repo uses databases `auction` (dev) and `auction_test` (tests), user `postgres` without a password on localhost. Dev admin credentials are in `.admin-dev-login.txt` (git-ignored). **Delete that file and set your own password before using this for real.**

## Operating the auction

1. **Create** an auction at `/admin`. You must enter the initial purse and bid increment in rupees (no defaults are assumed), plus squad size, overseas limit and optional bid timer. Ten default teams are created.
2. **Teams tab**: rename, set logo/colour, adjust purse/squad rules (locked once started, except logo/colour).
3. **Players tab**: add manually, upload photos, or **Import Excel/CSV** (download the template; columns: Name, Nationality, Age, Role (optional), Batting Style, Bowling Style, Base Price (₹, whole rupees), Category, Overseas). Import shows a preview with errors and duplicates before committing.
4. **Settings tab**: bid-increment tiers, base-price categories, timer, rounds. Retention / Right-to-Match are stored as flags only (not enforced) until implemented against the season's official rules.
5. Press **Show on TV** and open `/auction/live` on the TV browser (F11 for full screen).
6. **Start auction**, then for each player: click a player (or Next / Random) → **Start bidding** → click a team, confirm the suggested amount (or edit) → **Confirm bid** → repeat → **SOLD** or **UNSOLD**.
   - Bidding never touches purses. Purse is deducted only at SOLD, atomically.
   - **Withdraw bid** removes a mistaken last bid (kept in the audit trail). **Undo last** reverses the most recent SOLD/UNSOLD (purse refunded, squad restored, player returns to the block with bids intact).
   - **Pause/Resume** blocks bidding and shows a banner on the TV. **Complete** ends the auction. UNSOLD players can be re-selected for another round.
7. **History tab**: filter by team/player/status/category; Excel exports (purchased players, squads, remaining purse, unsold, full history, or everything).
8. **Settings → Danger zone**: Reset needs the auction name *and* the admin password.

All money is stored as integer **rupees** (no float errors) and entered in rupees everywhere. Large values display as ₹2.5 L / ₹2.2 Cr. A single amount can be at most about ₹214 Cr (Postgres Int). Player role is optional (e.g. leagues that only use an "Under 20" category).

## Architecture notes

- **Database is the source of truth.** Every state-changing action runs in one Postgres transaction that first locks the auction row (`SELECT … FOR UPDATE`), so mutations on one auction are serialised. Each action appends an ordered `AuctionEvent` (gap-free `seq`) and bumps `version`.
- **Idempotency**: the admin UI sends a `requestId` with each action; `(auctionId, requestId)` is unique, so replays are no-ops (no double SOLD).
- **DB-level guards**: `CHECK (spent >= 0 AND spent <= initialPurse)`, unique squad assignment per player, unique lot numbers and bid sequences.
- **Realtime**: `/api/public/stream` (SSE) sends a full public snapshot on connect and whenever `version` changes (in-process notifier + 1.5 s DB poll, so it also works across multiple processes). The client ignores duplicate versions, auto-reconnects, re-syncs on reconnect, and shows a "Reconnecting…" badge. The TV never replays old SOLD/UNSOLD animations after a refresh.
- **Security**: admin pages and `/api/admin/*` require a signed httpOnly session cookie (middleware plus per-route checks); login is rate-limited; cross-origin posts are rejected; uploads are content-sniffed (PNG/JPEG/WebP, 4 MB) and served from a non-public directory; the public snapshot contains no admin data or secrets. Auth events and auction actions are audited (`AuditLog`, `AuctionEvent`).

Schema: `prisma/schema.prisma`; migrations in `prisma/migrations` (`init`, `integrity_checks`).

## Tests and checks

```powershell
npm run typecheck
npm run lint
npm test            # unit + DB integration tests; uses the auction_test database
npm run build
```

Integration tests need `auction_test` migrated: `$env:DATABASE_URL="postgresql://postgres@localhost:5432/auction_test"; npx prisma migrate deploy`. (Override with `TEST_DATABASE_URL`.) Tests never touch the dev database.

Note: `package.json` overrides `rollup` with `@rollup/wasm-node` because Windows Application Control blocked rollup's native binary on the dev machine. It only affects Vitest; remove the override if your environment allows native binaries.

## Deployment (VPS / any Node host)

1. Provision PostgreSQL; set `DATABASE_URL`, `SESSION_SECRET`, `ADMIN_USERNAME`, `ADMIN_PASSWORD_HASH_B64`, and a persistent `UPLOAD_DIR` in the host's environment (never commit `.env`).
2. `npm ci && npx prisma migrate deploy && npm run build && npm start` (port 3000; use `PORT` to change).
3. Put it behind HTTPS (Caddy/Nginx). For SSE, disable proxy buffering for `/api/public/stream` (the route sends `X-Accel-Buffering: no`; Nginx also needs `proxy_read_timeout` ≥ 1 h).
4. Cookies are `Secure` in production, so HTTPS is required unless you set `INSECURE_COOKIES=1` for a closed LAN.
5. Run a single Node process or several; all state lives in Postgres. For a venue with unreliable internet, running the whole stack on the admin laptop and pointing the TV browser at the laptop's LAN IP (`http://<laptop-ip>:3000/auction/live`) is the most reliable setup.
