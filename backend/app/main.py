"""DAMREC Library API. Run locally: fastapi dev app/main.py"""
import os
import re
from pathlib import Path
from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse
from fastapi.middleware.cors import CORSMiddleware

from .db import DATABASE_URL, SessionLocal
from .migrate import run_migrations
from .routers import admin, analytics, shop, tracks
from .seed import seed
from .storage import storage


@asynccontextmanager
async def lifespan(_: FastAPI):
    run_migrations()  # creates/updates tables to match the models
    # Placeholder tracks: only for local development (SQLite), unless asked for explicitly.
    if os.getenv("SEED_PLACEHOLDERS", "true" if DATABASE_URL.startswith("sqlite") else "false") == "true":
        with SessionLocal() as db:
            seed(db)
    yield


app = FastAPI(title="DAMREC Library API", lifespan=lifespan)

# Locally, Angular's dev proxy makes CORS unnecessary. In production the frontend lives on
# another subdomain (e.g. library.damrec.se), so set CORS_ORIGINS on Railway.
origins = [o for o in os.getenv("CORS_ORIGINS", "").split(",") if o]
if origins:
    app.add_middleware(CORSMiddleware, allow_origins=origins, allow_methods=["*"], allow_headers=["*"])

app.include_router(tracks.router)
app.include_router(admin.router)
app.include_router(shop.router)
app.include_router(analytics.router)
app.include_router(analytics.admin)



@app.get("/media/{path:path}", include_in_schema=False)
def media(path: str):
    """Previews and covers only: everything here maps to the public/ part of storage.
    Locally the file is sent directly; with Hetzner, a redirect to a short-lived link."""
    return storage.public_response(f"public/{path}")


@app.get("/api/health")
def health():
    return {"status": "ok"}


# --- the Angular app (production) ----------------------------------------------
# In the Docker image, the built frontend is in STATIC_DIR and this server delivers it,
# so the site and the API share one origin: no CORS, no second service.
STATIC_DIR = os.getenv("STATIC_DIR")
if STATIC_DIR and Path(STATIC_DIR).is_dir():
    static_root = Path(STATIC_DIR).resolve()

    @app.get("/{path:path}", include_in_schema=False)
    def frontend(path: str):
        if path.startswith(("api/", "media/")):
            raise HTTPException(404)
        file = (static_root / path).resolve()
        if path and file.is_file() and file.is_relative_to(static_root):
            # Build output has content hashes in file names (main-ABC123.js): cache forever.
            hashed = re.search(r"-[A-Za-z0-9_]{8,}\.(js|css)$", file.name)
            cache = "public, max-age=31536000, immutable" if hashed else "no-cache"
            return FileResponse(file, headers={"Cache-Control": cache})
        # Any other path is an Angular route (/tracks/x, /cart …): serve the app shell.
        return FileResponse(static_root / "index.html", headers={"Cache-Control": "no-cache"})
