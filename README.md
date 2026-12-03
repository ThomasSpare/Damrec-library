# DAMREC Library

An online music library for dark, ambient electronic music. Each track is sold in several lengths (Full, 60s, 30s, 15s, Loop) with optional stems.

This is also a project for learning Angular, coming from React.

## Stack
- **frontend/**: Angular 22 (standalone components, signals, new control flow, lazy routes)
- **backend/**: Python FastAPI + PostgreSQL *(coming next)*
- Hosting: Railway · Audio storage: Cloudflare R2 · Payments: Stripe

## Run the frontend
```bash
cd frontend
npm install
npm start   # http://localhost:4200
```

## Progress
- [x] Phase 1: Catalog, track detail page, global audio player (mock data)
- [ ] Phase 2: FastAPI backend + HTTP
- [ ] Phase 3: Cart & Stripe checkout
- [ ] Phase 4: Secure downloads (versions + stems)
- [ ] Phase 5: Admin upload forms
- [ ] Phase 6: SSR, SEO, polish

The files in `frontend/public/previews/` are generated placeholder drones, not real tracks.
