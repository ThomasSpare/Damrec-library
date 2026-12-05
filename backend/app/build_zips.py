"""Prebuild the "Everything" zips for tracks that don't have them yet (e.g. uploaded before
zips were prebuilt). Works with local storage and with the bucket. Safe to re-run.

  .venv/bin/python -m app.build_zips
"""
import tempfile
from pathlib import Path

from sqlalchemy import select
from sqlalchemy.orm import selectinload

from .db import SessionLocal
from .models import Track
from .storage import build_zip_from_storage, storage, zip_key


def main() -> None:
    with SessionLocal() as db:
        tracks = db.scalars(select(Track).options(selectinload(Track.versions), selectinload(Track.stems))).all()
        for track in tracks:
            if not track.purchasable:
                continue  # placeholders have no masters
            for with_stems in ([False, True] if track.stems else [False]):
                key = zip_key(track.slug, with_stems)
                if storage.exists(key):
                    continue
                with tempfile.TemporaryDirectory() as tmp:
                    storage.put_file(key, build_zip_from_storage(track, with_stems, Path(tmp)))
                print("built", key)
    print("Done.")


if __name__ == "__main__":
    main()
