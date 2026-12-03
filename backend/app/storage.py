"""File storage on local disk. (On Railway this moves to Cloudflare R2 — disk there is wiped on deploy.)

media/
  public/            served at /media — previews and cover images only
    previews/<slug>/<version>.mp3
    covers/<slug>.jpg
  private/           NEVER served — the masters you sell
    <slug>/versions/<version>.wav
    <slug>/stems/<stem>.wav
"""
import logging
import os
import re
import shutil
import subprocess
from pathlib import Path

import mutagen
from fastapi import HTTPException, UploadFile

log = logging.getLogger(__name__)

MEDIA_DIR = Path(os.getenv("MEDIA_DIR", "media")).resolve()
PUBLIC_DIR = MEDIA_DIR / "public"
PRIVATE_DIR = MEDIA_DIR / "private"

AUDIO_TYPES = {".wav", ".aif", ".aiff", ".flac", ".mp3"}
IMAGE_TYPES = {".jpg", ".jpeg", ".png", ".webp"}


def slugify(text: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-") or "untitled"


def save_upload(upload: UploadFile, folder: Path, name: str, allowed: set[str]) -> Path:
    ext = Path(upload.filename or "").suffix.lower()
    if ext not in allowed:
        raise HTTPException(400, f"{upload.filename}: file type must be one of {', '.join(sorted(allowed))}")
    folder.mkdir(parents=True, exist_ok=True)
    dest = folder / f"{slugify(name)}{ext}"
    with dest.open("wb") as out:
        shutil.copyfileobj(upload.file, out)
    return dest


def audio_duration(path: Path) -> int:
    info = mutagen.File(path)
    if info is None or not getattr(info, "info", None):
        raise HTTPException(400, f"{path.name}: could not read this audio file")
    return round(info.info.length)


def make_preview(master: Path, slug: str, label: str) -> str:
    """Create the public preview for a master and return its URL.

    With ffmpeg installed: a 128 kbps MP3 (small, and not worth stealing).
    Without it: a copy of the master — fine for local testing, NOT for production.
    """
    folder = PUBLIC_DIR / "previews" / slug
    folder.mkdir(parents=True, exist_ok=True)
    if shutil.which("ffmpeg"):
        dest = folder / f"{slugify(label)}.mp3"
        subprocess.run(
            ["ffmpeg", "-y", "-loglevel", "error", "-i", str(master), "-b:a", "128k", str(dest)],
            check=True,
        )
    else:
        log.warning("ffmpeg not installed: using the full-quality file as the preview for %s", master.name)
        dest = folder / f"{slugify(label)}{master.suffix}"
        shutil.copyfile(master, dest)
    return public_url(dest)


def public_url(path: Path) -> str:
    return "/media/" + path.relative_to(PUBLIC_DIR).as_posix()


def delete_track_files(slug: str) -> None:
    shutil.rmtree(PUBLIC_DIR / "previews" / slug, ignore_errors=True)
    shutil.rmtree(PRIVATE_DIR / slug, ignore_errors=True)
    for cover in (PUBLIC_DIR / "covers").glob(f"{slug}.*"):
        cover.unlink(missing_ok=True)
