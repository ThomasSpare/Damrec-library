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

## Progress
- [x] Phase 1: Catalog, track detail page, global audio player (mock data)
- [x] Phase 2: FastAPI backend + HTTP (`httpResource`, dev proxy)
- [x] Phase 2b: Server-side search & filters, filters in the URL, RxJS debouncing
- [ ] Phase 3: Cart & Stripe checkout
- [ ] Phase 4: Secure downloads (versions + stems)
- [x] Phase 5: Admin upload forms (Reactive Forms, guard, interceptor, upload progress)
- [ ] Phase 6: SSR, SEO, polish

The files in `frontend/public/previews/` are generated placeholder drones, not real tracks.
