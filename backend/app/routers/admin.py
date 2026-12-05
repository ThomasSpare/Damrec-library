"""Admin API: upload and delete tracks. Every route requires the X-Admin-Token header."""
import random
import tempfile
from pathlib import Path

from fastapi import APIRouter, Depends, File, Form, HTTPException, Response, UploadFile
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..auth import require_admin
from ..licensing import EXTENDED_PRICE_MULTIPLIER
from ..db import get_db
from ..models import Mood, Order, OrderItem, Stem, Track, TrackVersion
from ..schemas import TrackOut
from ..storage import (
    AUDIO_TYPES, IMAGE_TYPES,
    audio_duration, build_zip, delete_track_files, make_preview, public_url, save_upload, slugify, storage,
    zip_key,
)

router = APIRouter(prefix="/api/admin", tags=["admin"], dependencies=[Depends(require_admin)])

# Form field name → version label, in display order.
VERSION_FIELDS = {"full": "Full", "v60": "60s", "v30": "30s", "v15": "15s", "loop": "Loop"}


@router.get("/ping")
def ping():
    """Lets the frontend check whether a token is valid."""
    return {"ok": True}


@router.post("/tracks", response_model=TrackOut, status_code=201)
def create_track(
    title: str = Form(min_length=1, max_length=200),
    bpm: int = Form(ge=20, le=300),
    key: str = Form(min_length=1, max_length=20),
    moods: str = Form("", description="Comma-separated, e.g. 'Dark, Ambient'"),
    description: str = Form("", max_length=2000),
    price_sek: int = Form(alias="priceSek", ge=0),
    extended_price_sek: int | None = Form(None, alias="extendedPriceSek", ge=0),
    stems_price_sek: int = Form(0, alias="stemsPriceSek", ge=0),
    full: UploadFile = File(),
    v60: UploadFile | None = File(None),
    v30: UploadFile | None = File(None),
    v15: UploadFile | None = File(None),
    loop: UploadFile | None = File(None),
    stems: list[UploadFile] | None = File(None),
    cover: UploadFile | None = File(None),
    db: Session = Depends(get_db),
):
    slug = _unique_slug(db, slugify(title))
    title = title.strip()
    folder = slugify(title)  # folder name inside the zips
    uploads = {"full": full, "v60": v60, "v30": v30, "v15": v15, "loop": loop}
    try:
        # Work on local temporary copies (ffmpeg, duration, zips need real files),
        # then hand the results to storage: local disk or Hetzner.
        with tempfile.TemporaryDirectory() as tmp:
            work = Path(tmp)
            versions, version_entries = [], []
            for position, (field, label) in enumerate(VERSION_FIELDS.items()):
                upload = uploads[field]
                if upload is None:
                    continue
                master = save_upload(upload, work / "versions", label, AUDIO_TYPES)
                master_key = f"private/{slug}/versions/{master.name}"
                storage.put_file(master_key, master)
                preview = make_preview(master, work / "previews", label)
                preview_key = f"public/previews/{slug}/{preview.name}"
                storage.put_file(preview_key, preview)
                versions.append(TrackVersion(
                    position=position, label=label, duration_sec=audio_duration(master),
                    preview_url=public_url(preview_key), file_path=master_key,
                ))
                version_entries.append((master, f"{folder}/{title} ({label}){master.suffix}"))

            stem_rows, stem_entries = [], []
            for position, upload in enumerate(stems or []):
                name = Path(upload.filename or f"stem-{position + 1}").stem[:60]
                master = save_upload(upload, work / "stems", name, AUDIO_TYPES)
                stem_key = f"private/{slug}/stems/{master.name}"
                storage.put_file(stem_key, master)
                stem_rows.append(Stem(position=position, name=name, file_path=stem_key))
                stem_entries.append((master, f"{folder}/Stems/{name}{master.suffix}"))

            # Prebuild the "Everything" zips, so buyers don't wait for one to be assembled.
            storage.put_file(zip_key(slug, False), build_zip(work / "versions.zip", version_entries))
            if stem_entries:
                storage.put_file(
                    zip_key(slug, True), build_zip(work / "versions-stems.zip", version_entries + stem_entries)
                )

            if cover is not None:
                image = save_upload(cover, work / "cover", slug, IMAGE_TYPES)
                cover_key = f"public/covers/{image.name}"
                storage.put_file(cover_key, image)
                cover_css = f"center / cover no-repeat url('{public_url(cover_key)}')"
            else:
                cover_css = _random_gradient()

        track = Track(
            slug=slug, title=title, bpm=bpm, key=key.strip(), description=description.strip(),
            cover=cover_css, price_sek=price_sek, stems_price_sek=stems_price_sek,
            extended_price_sek=(
                extended_price_sek if extended_price_sek is not None else price_sek * EXTENDED_PRICE_MULTIPLIER
            ),
            moods=_get_or_create_moods(db, moods), versions=versions, stems=stem_rows,
        )
        db.add(track)
        db.commit()
    except Exception:
        # Don't leave half-saved files or rows behind.
        db.rollback()
        delete_track_files(slug)
        raise
    db.refresh(track)
    return track


@router.delete("/tracks/{track_id}", status_code=204)
def delete_track(track_id: int, db: Session = Depends(get_db)):
    track = db.get(Track, track_id)
    if track is None:
        raise HTTPException(404, "Track not found")
    sold = db.scalar(
        select(OrderItem.id).join(Order).where(OrderItem.track_id == track_id, Order.status == "paid").limit(1)
    )
    if sold is not None:
        raise HTTPException(409, "This track has been sold, so buyers still need its files. It can't be deleted.")
    # Unpaid (abandoned) orders for this track can go.
    for item in db.scalars(select(OrderItem).where(OrderItem.track_id == track_id)):
        db.delete(item)
    slug = track.slug
    db.delete(track)
    db.commit()
    delete_track_files(slug)
    return Response(status_code=204)


def _unique_slug(db: Session, base: str) -> str:
    slug, n = base, 2
    while db.scalar(select(Track.id).where(Track.slug == slug)) is not None:
        slug, n = f"{base}-{n}", n + 1
    return slug


def _get_or_create_moods(db: Session, raw: str) -> list[Mood]:
    names = list(dict.fromkeys(m.strip().title() for m in raw.split(",") if m.strip()))
    existing = {m.name: m for m in db.scalars(select(Mood).where(Mood.name.in_(names)))}
    return [existing.get(name) or Mood(name=name[:40]) for name in names]


def _random_gradient() -> str:
    """A dark placeholder cover until you upload artwork."""
    hue = random.randint(0, 359)
    return (f"linear-gradient(135deg, hsl({hue} 30% 10%) 0%, "
            f"hsl({(hue + 40) % 360} 35% 22%) 55%, hsl({hue} 20% 4%) 100%)")
