# DAMREC Library

An online music library for dark, ambient electronic music. Each track is sold in several lengths (Full, 60s, 30s, 15s, Loop) with optional stems.

This is also a project for learning Angular, coming from React.

## Stack
- **frontend/**: Angular 22 (standalone components, signals, new control flow, lazy routes)
- **backend/**: Python FastAPI + SQLAlchemy (SQLite locally, PostgreSQL on Railway)
- Hosting: Railway · Audio storage: Cloudflare R2 · Payments: Stripe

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
- [ ] Email buyers their order link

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
| `DOWNLOAD_SECRET` | Signs download links (random per restart if unset) |
| `FRONTEND_URL` | Where Stripe returns buyers (default `http://localhost:4200`) |
| `DATABASE_URL` | Postgres in production (SQLite locally if unset) |

## Progress
- [x] Phase 1: Catalog, track detail page, global audio player (mock data)
- [x] Phase 2: FastAPI backend + HTTP (`httpResource`, dev proxy)
- [x] Phase 2b: Server-side search & filters, filters in the URL, RxJS debouncing
- [x] Phase 3: Cart & Stripe checkout
- [x] Phase 4: Secure downloads (signed, expiring links; zip per track)
- [x] Phase 5: Admin upload forms (Reactive Forms, guard, interceptor, upload progress)
- [x] Licensing: Standard/Extended tiers, consent at checkout, licence certificates
- [ ] Phase 6: SSR, SEO, polish

The files in `frontend/public/previews/` are generated placeholder drones, not real tracks.
