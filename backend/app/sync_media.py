"""Copy local media files (backend/media) to object storage, keeping the same keys.

  S3_BUCKET=… S3_ENDPOINT=… S3_REGION=… S3_ACCESS_KEY=… S3_SECRET_KEY=… \
  .venv/bin/python -m app.sync_media

Safe to run more than once: files already in the bucket are skipped.
"""
from .storage import MEDIA_DIR, S3Storage, storage


def main() -> None:
    if not isinstance(storage, S3Storage):
        raise SystemExit("Set the S3_* variables first: this copies local files to the bucket.")
    files = [p for p in MEDIA_DIR.rglob("*") if p.is_file() and p.relative_to(MEDIA_DIR).parts[0] in ("public", "private")]
    uploaded = 0
    for path in files:
        key = path.relative_to(MEDIA_DIR).as_posix()
        if storage.exists(key):
            continue
        storage.put_file(key, path)
        uploaded += 1
        print("uploaded", key)
    print(f"Done: {uploaded} uploaded, {len(files) - uploaded} already there.")
    print("Building any missing zips in the bucket…")
    from . import build_zips

    build_zips.main()


if __name__ == "__main__":
    main()
