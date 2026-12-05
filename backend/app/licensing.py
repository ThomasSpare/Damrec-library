"""Licence tiers and terms.

!!! BEFORE SELLING FOR REAL:
  1. Have a lawyer review licence_terms/v<N>.txt.
  2. Section 2 says "Royalty-free". Keep it only once STIM has confirmed in writing that the
     library works are not covered by your membership (or have been withdrawn from it).

Changing the terms? Never edit a published version: copy it to v<N+1>.txt and bump
TERMS_VERSION. Every order stores the version the buyer agreed to, and certificates
always show that version.
"""
import re
import secrets
from pathlib import Path

TERMS_VERSION = "1"
TERMS_DIR = Path(__file__).parent / "licence_terms"

LICENCES = {
    "standard": {
        "name": "Standard",
        "summary": [
            "YouTube, social media, podcasts, streams (monetised)",
            "Online corporate and event videos",
            "Client work",
            "Unlimited productions, worldwide, forever",
        ],
    },
    "extended": {
        "name": "Extended",
        "summary": [
            "Everything in Standard",
            "Paid online advertising",
            "Games and apps",
            "Films on streaming / VOD, festivals",
        ],
    },
}

EXTENDED_PRICE_MULTIPLIER = 3  # default Extended price when uploading a track

_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"  # no 0/O, 1/I: easy to read aloud


def new_licence_code() -> str:
    return "DMR-" + "".join(secrets.choice(_CODE_ALPHABET) for _ in range(8))


def terms_text(version: str) -> str | None:
    if not re.fullmatch(r"\d+", version):
        return None
    path = TERMS_DIR / f"v{version}.txt"
    return path.read_text(encoding="utf-8") if path.is_file() else None
