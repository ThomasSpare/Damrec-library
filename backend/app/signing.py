"""Signed, expiring download URLs.

A download link looks like /api/downloads/<order>/<kind>/<id>?exp=1733400000&sig=…
The signature is an HMAC over everything else, made with a secret only the server knows,
so a link can't be altered (e.g. to another file) and stops working after `exp`.
This is the same idea as S3/R2 "presigned URLs", which replace this once files move to R2.
"""
import hashlib
import hmac
import os
import secrets
import time

# Without DOWNLOAD_SECRET, a random one is used: links then stop working when the server
# restarts — harmless, since the order page always fetches fresh links.
_SECRET = (os.getenv("DOWNLOAD_SECRET") or secrets.token_hex(32)).encode()
LINK_LIFETIME_SEC = 60 * 60


def _signature(path: str, exp: int) -> str:
    return hmac.new(_SECRET, f"{path}:{exp}".encode(), hashlib.sha256).hexdigest()


def sign(path: str) -> str:
    exp = int(time.time()) + LINK_LIFETIME_SEC
    return f"{path}?exp={exp}&sig={_signature(path, exp)}"


def verify(path: str, exp: int, sig: str) -> bool:
    return exp >= time.time() and hmac.compare_digest(sig, _signature(path, exp))
