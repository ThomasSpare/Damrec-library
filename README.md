# DAMREC Library

An online music library for dark, ambient electronic music. Each track is sold in several lengths (Full, 60s, 30s, 15s, Loop) with optional stems.

This is also a project for learning Angular, coming from React.

## Stack
- **frontend/**: Angular 22 (standalone components, signals, new control flow, lazy routes)
- **backend/**: Python FastAPI + SQLAlchemy (SQLite locally, PostgreSQL on Railway)
- Hosting: Railway (EU West) · Audio storage: Hetzner Object Storage (Helsinki) · Payments: Stripe · Email: SendGrid

## Run locally (two terminals)
```bash
# 1. Backend: http://localhost:8000 (API docs at /docs)
cd backend
python3.11 -m venv .venv && .venv/bin/pip install -r requirements.txt   # first time only
ADMIN_TOKEN=pick-a-long-secret .venv/bin/fastapi dev app/main.py

# 2. Frontend: http://localhost:4200 (proxies /api to the backend)
cd frontend
npm install   # first time only
npm start
```
The database is created and filled with placeholder tracks on first start.

## Uploading your own music
Go to http://localhost:4200/admin and log in with your `ADMIN_TOKEN`.
- Uploaded masters are stored in `backend/media/private/`, which is never served.
- Previews go in `backend/media/public/`. Install ffmpeg (`brew install ffmpeg`) to get 128 kbps MP3 previews; without it the preview is a copy of the master (fine locally, not in production).

## File storage
Locally, files live in `backend/media/`. In production they live in a **private Hetzner Object Storage bucket (Helsinki)**:
previews and covers are served through short-lived redirects, purchased files through 5-minute presigned links.

| Variable | Example |
|---|---|
| `S3_BUCKET` | `damrec-library` |
| `S3_ENDPOINT` | `https://hel1.your-objectstorage.com` |
| `S3_REGION` | `hel1` |
| `S3_ACCESS_KEY` / `S3_SECRET_KEY` | from Hetzner Console → Object Storage → Manage credentials |

Copy existing local files to the bucket (and build any missing zips): `.venv/bin/python -m app.sync_media` with the `S3_*` variables set.

## Deploying to Railway (EU)
The repo root `Dockerfile` builds Angular and runs FastAPI (with ffmpeg); FastAPI serves the site and the API on one domain.
1. New Railway project → **Deploy from GitHub repo** (this repo). `railway.json` makes it use the Dockerfile.
2. Add **PostgreSQL** to the project.
3. In **both** services: Settings → Region → **EU West (Amsterdam)**.
4. App service variables: `DATABASE_URL=${{Postgres.DATABASE_URL}}`, the `S3_*` variables, `ADMIN_TOKEN`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `DOWNLOAD_SECRET`, `FRONTEND_URL=https://library.damrec.se`, `SENDGRID_API_KEY`, `EMAIL_REPLY_TO`, `SALE_NOTIFY_EMAIL`.
5. Settings → Networking → **Custom domain** `library.damrec.se`, then add the CNAME record Railway shows at your DNS provider.
6. Stripe → Developers → Webhooks → add `https://library.damrec.se/api/stripe/webhook` (event `checkout.session.completed`) and put its `whsec_…` in `STRIPE_WEBHOOK_SECRET`.

## Analytics
`/admin/analytics`: where visitors come from (sources, referring pages, `utm_*` campaigns), where they are
(country, region, city), devices and languages, and which tracks and versions get played (and played to the end).

- No cookies and no stored IP addresses: the location is looked up locally, then the IP is dropped. A visitor
  is an anonymous id that changes every day. Still mention it in the privacy policy.
- Locations come from DB-IP City Lite (CC BY 4.0), downloaded at Docker build time. Locally:
  `cd backend && .venv/bin/python scripts/fetch_geoip.py`.
- Tag your own links to see campaigns, e.g. `https://library.damrec.se/?utm_source=instagram&utm_campaign=launch`.
- Your own visits: logging in to admin stops your browser being counted, and the analytics page can exclude your current IP.

## Database migrations
The schema is managed with Alembic and migrations run automatically when the backend starts.
After changing a model in `backend/app/models.py`:
```bash
cd backend
.venv/bin/alembic revision --autogenerate -m "describe the change"   # then read the generated file
.venv/bin/alembic check                                                # models and migrations match?
```

## Licensing
- Tiers: **Standard** and **Extended** (`backend/app/licensing.py`); terms in `backend/app/licence_terms/v1.txt`.
- Each purchase gets a licence code (`DMR-XXXXXXXX`) and a printable certificate at `/order/<token>/licence/<code>`.
- Changing the terms: never edit a published version. Add `v2.txt` and bump `TERMS_VERSION`; old orders keep showing the version they agreed to.

**Before selling for real:**
- [ ] Lawyer review of the licence terms
- [ ] Written confirmation from STIM that the library works are outside your membership (or withdrawn), before claiming "royalty-free"
- [ ] Turn on Stripe Tax (EU VAT on digital sales)

## Payments (Stripe test mode)
1. Create a free account at https://dashboard.stripe.com and stay in **test mode**.
2. Copy the **secret key** (`sk_test_…`) from Developers → API keys.
3. Start the backend with it:
   ```bash
   ADMIN_TOKEN='…' STRIPE_SECRET_KEY='sk_test_…' .venv/bin/fastapi dev app/main.py
   ```
4. Pay with the test card `4242 4242 4242 4242`, any future date, any CVC.

The order page confirms the payment by asking Stripe directly, so webhooks are optional locally.
To test them too: `brew install stripe/stripe-cli/stripe`, `stripe login`, then
`stripe listen --forward-to localhost:8000/api/stripe/webhook` and start the backend with the
`whsec_…` it prints as `STRIPE_WEBHOOK_SECRET`.

| Variable | Purpose |
|---|---|
| `ADMIN_TOKEN` | Password for /admin |
| `STRIPE_SECRET_KEY` | Stripe API key (`sk_test_…` / `sk_live_…`) |
| `STRIPE_WEBHOOK_SECRET` | Verifies that webhook calls come from Stripe |
| `DOWNLOAD_SECRET` | Signs download links (random per restart if unset: set it in production) |
| `FRONTEND_URL` | Where Stripe returns buyers and email links point (default `http://localhost:4200`) |
| `SENDGRID_API_KEY` | SendGrid key with only the "Mail Send" permission. Unset: emails are printed in the backend log |
| `EMAIL_FROM` | Sender, default `DAMREC Library <library@damrec.se>` (domain must be authenticated in SendGrid) |
| `EMAIL_REPLY_TO` | Optional: where buyers' replies go |
| `SALE_NOTIFY_EMAIL` | Optional: you get an email for every sale |
| `ANALYTICS_TZ` | Optional: time zone for the analytics chart's days (default `Europe/Stockholm`) |
| `ANALYTICS_RETENTION_DAYS` | Optional: analytics events older than this are deleted (default 400) |
| `GEOIP_DB` | Optional: path to the GeoIP `.mmdb` file (the Docker image downloads it) |
| `DATABASE_URL` | Postgres in production (SQLite locally if unset) |

## Progress
- [x] Phase 1: Catalog, track detail page, global audio player (mock data)
- [x] Phase 2: FastAPI backend + HTTP (`httpResource`, dev proxy)
- [x] Phase 2b: Server-side search & filters, filters in the URL, RxJS debouncing
- [x] Phase 3: Cart & Stripe checkout
- [x] Phase 4: Secure downloads (signed, expiring links; zip per track)
- [x] Phase 5: Admin upload forms (Reactive Forms, guard, interceptor, upload progress)
- [x] Licensing: Standard/Extended tiers, consent at checkout, licence certificates
- [x] Emails: order confirmation, "lost your link" page, sale notifications (SendGrid)
- [x] Object storage (Hetzner, Helsinki) + Docker/Railway setup
- [x] First deploy to Railway (EU)
- [x] Analytics: sources, locations, devices, plays per track
- [ ] Admin: edit tracks, list sales
- [ ] Phase 6: SSR, SEO, polish

The files in `frontend/public/previews/` are generated placeholder drones, not real tracks.
