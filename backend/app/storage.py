"""File storage: local disk in development, S3-compatible object storage (Hetzner) in production.

Every file has a *key* — a path like "private/night-engine/versions/full.wav":

  public/previews/<slug>/<version>.mp3      served via /media/previews/…
  public/covers/<slug>.jpg                  served via /media/covers/…
  private/<slug>/versions/<version>.wav     masters — only via signed download links
  private/<slug>/stems/<stem>.wav
  private/<slug>/zips/versions.zip          prebuilt at upload time
  private/<slug>/zips/versions-stems.zip

Set these to use object storage (otherwise files go to MEDIA_DIR on local disk):
  S3_BUCKET, S3_ENDPOINT (e.g. https://hel1.your-objectstorage.com), S3_REGION (e.g. hel1),
  S3_ACCESS_KEY, S3_SECRET_KEY

The bucket stays PRIVATE. Browsers never get permanent URLs: the backend hands out
short-lived presigned links (previews/covers ~1 h, purchased downloads 5 min).
"""
import logging
import mimetypes
import os
import re
import shutil
import subprocess
import unicodedata
import zipfile
from pathlib import Path
from urllib.parse import quote

import mutagen
from fastapi import HTTPException, UploadFile
from fastapi.responses import FileResponse, RedirectResponse, Response

log = logging.getLogger("uvicorn.error")

MEDIA_DIR = Path(os.getenv("MEDIA_DIR", "media")).resolve()

AUDIO_TYPES = {".wav", ".aif", ".aiff", ".flac", ".mp3"}
IMAGE_TYPES = {".jpg", ".jpeg", ".png", ".webp"}

PUBLIC_LINK_SECONDS = 60 * 60  # previews and covers
DOWNLOAD_LINK_SECONDS = 5 * 60  # purchased files: the click happens right away


# --- backends -----------------------------------------------------------------

class LocalStorage:
    """Files under MEDIA_DIR. Same keys as S3, so switching is only configuration."""

    def __init__(self, root: Path):
        self.root = root

    def _path(self, key: str) -> Path:
        path = (self.root / key).resolve()
        if not path.is_relative_to(self.root):  # no "../" tricks
            raise HTTPException(404, "File not found.")
        return path

    def put_file(self, key: str, src: Path) -> None:
        dest = self._path(key)
        dest.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(src, dest)

    def exists(self, key: str) -> bool:
        return self._path(key).is_file()

    def fetch(self, key: str, dest: Path) -> None:
        shutil.copyfile(self._path(key), dest)

    def delete_prefix(self, prefix: str) -> None:
        for path in list(self.root.rglob("*")):
            if path.is_file() and path.relative_to(self.root).as_posix().startswith(prefix):
                path.unlink(missing_ok=True)

    def public_response(self, key: str) -> Response:
        path = self._path(key)
        if not path.is_file():
            raise HTTPException(404, "File not found.")
        return FileResponse(path)  # supports Range requests, so audio seeking works

    def download_response(self, key: str, filename: str) -> Response:
        path = self._path(key)
        if not path.is_file():
            raise HTTPException(404, "File is missing on the server.")
        return FileResponse(path, filename=filename)


class S3Storage:
    """Any S3-compatible object storage — here Hetzner Object Storage."""

    def __init__(self, bucket: str, endpoint: str, region: str, access_key: str, secret_key: str):
        import boto3
        from botocore.config import Config

        self.bucket = bucket
        self.client = boto3.client(
            "s3",
            endpoint_url=endpoint,
            region_name=region,
            aws_access_key_id=access_key,
            aws_secret_access_key=secret_key,
            config=Config(
                signature_version="s3v4",
                s3={"addressing_style": os.getenv("S3_ADDRESSING_STYLE", "virtual")},
                # Newer boto3 adds CRC checksums by default, which several non-AWS S3
                # services reject. Only send them when an operation really needs one.
                request_checksum_calculation="when_required",
                response_checksum_validation="when_required",
            ),
        )

    def put_file(self, key: str, src: Path) -> None:
        content_type = mimetypes.guess_type(src.name)[0] or "application/octet-stream"
        self.client.upload_file(str(src), self.bucket, key, ExtraArgs={"ContentType": content_type})

    def exists(self, key: str) -> bool:
        from botocore.exceptions import ClientError

        try:
            self.client.head_object(Bucket=self.bucket, Key=key)
            return True
        except ClientError:
            return False

    def fetch(self, key: str, dest: Path) -> None:
        self.client.download_file(self.bucket, key, str(dest))

    def delete_prefix(self, prefix: str) -> None:
        paginator = self.client.get_paginator("list_objects_v2")
        for page in paginator.paginate(Bucket=self.bucket, Prefix=prefix):
            keys = [{"Key": obj["Key"]} for obj in page.get("Contents", [])]
            if keys:
                self.client.delete_objects(Bucket=self.bucket, Delete={"Objects": keys, "Quiet": True})

    def _presign(self, key: str, seconds: int, download_name: str | None = None) -> str:
        params = {"Bucket": self.bucket, "Key": key}
        if download_name:
            params["ResponseContentDisposition"] = content_disposition(download_name)
        return self.client.generate_presigned_url("get_object", Params=params, ExpiresIn=seconds)

    def public_response(self, key: str) -> Response:
        # The browser may reuse this redirect for 10 min; the link inside is valid for 1 h.
        return RedirectResponse(
            self._presign(key, PUBLIC_LINK_SECONDS), status_code=302,
            headers={"Cache-Control": "private, max-age=600"},
        )

    def download_response(self, key: str, filename: str) -> Response:
        return RedirectResponse(
            self._presign(key, DOWNLOAD_LINK_SECONDS, download_name=filename), status_code=302,
            headers={"Cache-Control": "no-store"},
        )


def _create_storage() -> LocalStorage | S3Storage:
    bucket = os.getenv("S3_BUCKET")
    if not bucket:
        return LocalStorage(MEDIA_DIR)
    missing = [v for v in ("S3_ENDPOINT", "S3_REGION", "S3_ACCESS_KEY", "S3_SECRET_KEY") if not os.getenv(v)]
    if missing:
        raise RuntimeError(f"S3_BUCKET is set but these are missing: {', '.join(missing)}")
    return S3Storage(
        bucket, os.environ["S3_ENDPOINT"], os.environ["S3_REGION"],
        os.environ["S3_ACCESS_KEY"], os.environ["S3_SECRET_KEY"],
    )


storage = _create_storage()


# --- helpers ------------------------------------------------------------------

def slugify(text: str) -> str:
    """'Ström Över Ån' → 'strom-over-an' (accents removed rather than dropped)."""
    ascii_text = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]+", "-", ascii_text.lower()).strip("-") or "untitled"


def content_disposition(filename: str) -> str:
    """attachment; with an ASCII fallback plus the exact UTF-8 name (å, ä, ö…)."""
    ascii_name = unicodedata.normalize("NFKD", filename).encode("ascii", "ignore").decode()
    fallback = re.sub(r'[^A-Za-z0-9 ._()-]', "_", ascii_name)
    return f"attachment; filename=\"{fallback}\"; filename*=UTF-8''{quote(filename)}"


def public_url(key: str) -> str:
    """'public/previews/x/full.mp3' → '/media/previews/x/full.mp3' (stored in the database)."""
    return "/media/" + key.removeprefix("public/")


def save_upload(upload: UploadFile, folder: Path, name: str, allowed: set[str]) -> Path:
    """Write an upload to a local working folder (unique file name, checked type)."""
    ext = Path(upload.filename or "").suffix.lower()
    if ext not in allowed:
        raise HTTPException(400, f"{upload.filename}: file type must be one of {', '.join(sorted(allowed))}")
    folder.mkdir(parents=True, exist_ok=True)
    base = slugify(name)
    dest, n = folder / f"{base}{ext}", 2
    while dest.exists():  # two stems both called "Pad.wav" shouldn't overwrite each other
        dest, n = folder / f"{base}-{n}{ext}", n + 1
    with dest.open("wb") as out:
        shutil.copyfileobj(upload.file, out)
    return dest


def audio_duration(path: Path) -> int:
    info = mutagen.File(path)
    if info is None or not getattr(info, "info", None):
        raise HTTPException(400, f"{path.name}: could not read this audio file")
    return round(info.info.length)


def make_preview(master: Path, folder: Path, label: str) -> Path:
    """128 kbps MP3 with ffmpeg; without ffmpeg, a copy of the master (fine locally only)."""
    folder.mkdir(parents=True, exist_ok=True)
    if shutil.which("ffmpeg"):
        dest = folder / f"{slugify(label)}.mp3"
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(master), "-b:a", "128k", str(dest)], check=True)
    else:
        log.warning("ffmpeg not installed: using the full-quality file as the preview for %s", master.name)
        dest = folder / f"{slugify(label)}{master.suffix}"
        shutil.copyfile(master, dest)
    return dest


def build_zip(dest: Path, entries: list[tuple[Path, str]]) -> Path:
    """entries: (file on disk, path inside the zip). ZIP_STORED: audio barely compresses."""
    used: set[str] = set()
    with zipfile.ZipFile(dest, "w", zipfile.ZIP_STORED) as z:
        for src, arcname in entries:
            # Two stems both named "Pad" → "Pad.wav" and "Pad 2.wav"
            stem, suffix, n = arcname.removesuffix(Path(arcname).suffix), Path(arcname).suffix, 2
            while arcname.lower() in used:
                arcname, n = f"{stem} {n}{suffix}", n + 1
            used.add(arcname.lower())
            z.write(src, arcname)
    return dest


def zip_entries(track, with_stems: bool) -> list[tuple[str, str]]:
    """(storage key, path inside the zip) for a track's "Everything" zip."""
    folder = slugify(track.title)
    entries = [
        (v.file_path, f"{folder}/{track.title} ({v.label}){Path(v.file_path).suffix}")
        for v in track.versions if v.file_path
    ]
    if with_stems:
        entries += [(s.file_path, f"{folder}/Stems/{s.name}{Path(s.file_path).suffix}") for s in track.stems if s.file_path]
    return entries


def build_zip_from_storage(track, with_stems: bool, work: Path) -> Path:
    """Download a track's files from storage into `work` and zip them."""
    local_entries = []
    for i, (key, arcname) in enumerate(zip_entries(track, with_stems)):
        local = work / f"{i}{Path(key).suffix}"
        storage.fetch(key, local)
        local_entries.append((local, arcname))
    return build_zip(work / f"{track.slug}.zip", local_entries)


def zip_key(slug: str, with_stems: bool) -> str:
    return f"private/{slug}/zips/{'versions-stems' if with_stems else 'versions'}.zip"


def delete_track_files(slug: str) -> None:
    storage.delete_prefix(f"private/{slug}/")
    storage.delete_prefix(f"public/previews/{slug}/")
    storage.delete_prefix(f"public/covers/{slug}.")
