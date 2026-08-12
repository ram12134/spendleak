# SpendLeak

Multi-tenant ad fraud detection for SMB advertisers. Add multiple companies as workspaces, switch between their dashboards, drop a tracking snippet on each site, and see organic vs verified-paid vs fraud traffic ΓÇö plus the IPs causing the leak, with one-click blocking.

## Architecture

```
apps/api        NestJS + Prisma (PostgreSQL) + Redis
apps/dashboard  React + Vite + Recharts
```

**Auth (STUDIO-259 pattern):**
- EdDSA (Ed25519) signed JWTs, JWKS published at `/.well-known/jwks.json` so any downstream service can verify tokens offline.
- Redis permission-version counters: `pv:user:{id}` (embedded in the JWT, checked by `JwtAuthGuard` ΓÇö bump = logout everywhere) and `pv:ws:{ws}:{uid}` (bumped on role change/removal ΓÇö cached membership is invalidated on the *next request*, no token blocklist needed).
- Guard hierarchy: `JwtAuthGuard` ΓåÆ `WorkspaceGuard` (`x-workspace-id` header or route param) ΓåÆ `@RequirePermissions(...)` per route.
- Invite acceptance is bound to the invitee's authenticated email (closes the unverified-invite takeover hole). Role changes are transactional and audit-logged; OWNER can't be escalated or removed via the API.

**Multi-tenancy:** every company = a `Workspace`. A user can belong to many with different roles (OWNER / ADMIN / ANALYST / VIEWER). The dashboard switcher just changes the `x-workspace-id` header ΓÇö all queries are workspace-scoped.

**Tracking:** each workspace gets a public `trackingKey`. Customers paste:

```html
<script async src="https://YOUR_API/s/sl_xxxxxxxx.js"></script>
```

The snippet (dependency-free, <2KB) sends a page-view with client signals (webdriver flag, plugins, screen, timezone/language, fingerprint hash) and a one-time human-interaction beacon on first mousemove/scroll/touch/keydown.

**Fraud scoring (0ΓÇô100):** paid vs organic is classified from `gclid`/`fbclid`/`msclkid`/`utm_medium`. Score adds up: bot UA / webdriver (+40ΓÇô45), datacenter IP (+25), per-IP click velocity via Redis sliding counters (+15ΓÇô30), one IP cycling many click IDs (+15ΓÇô30), impossible viewport, tz/lang mismatch, paid-with-no-referrer. `>=70 FRAUD`, `40ΓÇô69 SUSPICIOUS`. **Leak Γé╣ = fraud paid clicks ├ù workspace est. CPC.**

**Blocking:** blocked IPs live in Postgres + a Redis set per workspace; `/v1/collect` drops their events at ingestion (204, nothing stored).

## Run it

```bash
docker compose up -d            # postgres + redis

cd apps/api
cp .env.example .env
npm install
npx prisma migrate dev --name init
npm run start:dev               # :4000

cd ../dashboard
npm install
npm run dev                     # :5173
```

Sign up ΓåÆ ΓÇ£+ Add companyΓÇ¥ ΓåÆ grab the snippet from the Install tab.

## Generate demo traffic

With a workspace's tracking key:

```bash
KEY=sl_yourkey API=http://localhost:4000
# organic
curl -s $API/v1/collect -H 'Content-Type: application/json' -d "{\"k\":\"$KEY\",\"u\":\"https://site.in/\",\"r\":\"https://google.com\",\"tz\":\"Asia/Kolkata\",\"lang\":\"en-IN\",\"sw\":1920,\"sh\":1080,\"pl\":3}"
# clean paid
curl -s $API/v1/collect -H 'Content-Type: application/json' -d "{\"k\":\"$KEY\",\"u\":\"https://site.in/?gclid=abc123\",\"r\":\"https://google.com\",\"tz\":\"Asia/Kolkata\",\"lang\":\"en-IN\",\"sw\":1440,\"sh\":900,\"pl\":2}"
# fraud paid (webdriver + burst) ΓÇö run this loop a few times
for i in $(seq 1 8); do curl -s $API/v1/collect -H 'Content-Type: application/json' -H 'User-Agent: HeadlessChrome' -d "{\"k\":\"$KEY\",\"u\":\"https://site.in/?gclid=bot$i\",\"wd\":true,\"pl\":0,\"sw\":800,\"sh\":600}"; done
```

The fraud IP will show under **Offending IPs** ΓÇö block it and re-run the loop to confirm events get dropped.

## Production notes

- Set `PUBLIC_API_ORIGIN` so the snippet points at the deployed API.
- Swap the datacenter-prefix heuristic for a MaxMind/IPinfo ASN lookup.
- Put `/v1/collect` behind a rate limiter; consider a queue (BullMQ) if ingest volume grows.
- Nodemailer wiring for invite emails hangs off `WorkspacesService.invite` (SMTP creds in `.env`).
