"""DAMREC Library API. Run locally: fastapi dev app/main.py"""
import os
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles
from fastapi.middleware.cors import CORSMiddleware

from .db import SessionLocal
from .migrate import run_migrations
from .routers import admin, shop, tracks
from .seed import seed
from .storage import PUBLIC_DIR


@asynccontextmanager
async def lifespan(_: FastAPI):
    run_migrations()  # creates/updates tables to match the models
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

# Only the public folder (previews, covers) is served. Masters in media/private never are.
PUBLIC_DIR.mkdir(parents=True, exist_ok=True)
app.mount("/media", StaticFiles(directory=PUBLIC_DIR), name="media")


@app.get("/api/health")
def health():
    return {"status": "ok"}
