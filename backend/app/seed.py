"""Placeholder catalog, moved here from the Angular mock file. Run: python -m app.seed"""
from sqlalchemy import select
from sqlalchemy.orm import Session

from .db import SessionLocal
from .models import Mood, Stem, Track, TrackVersion

TRACKS = [
    dict(slug="hollow-signal", title="Hollow Signal", bpm=70, key="A minor",
         moods=["Dark", "Tense", "Cinematic"],
         description="Slow-breathing drone with distant metallic pulses. Built for suspense and empty spaces.",
         cover="linear-gradient(135deg, #1b1f2a 0%, #3a2f4a 60%, #0c0d10 100%)",
         price_sek=490, stems_price_sek=290, full_sec=214,
         stems=["Drone", "Pulses", "Textures", "Sub"]),
    dict(slug="sodium-light", title="Sodium Light", bpm=84, key="G minor",
         moods=["Melancholic", "Urban", "Ambient"],
         description="Night-time city haze. Warm pads under a cold, flickering arpeggio.",
         cover="linear-gradient(135deg, #2a1a0e 0%, #6b3b12 45%, #0f0b08 100%)",
         price_sek=490, stems_price_sek=290, full_sec=187,
         stems=["Pads", "Arp", "Drums", "Bass", "FX"]),
    dict(slug="under-the-grid", title="Under the Grid", bpm=120, key="E minor",
         moods=["Dark", "Driving", "Industrial"],
         description="Mechanical low-end and buried rhythms. A machine room nobody visits.",
         cover="linear-gradient(135deg, #0d1a17 0%, #1e3b33 55%, #050807 100%)",
         price_sek=590, stems_price_sek=340, full_sec=241,
         stems=["Drums", "Bass", "Synths", "Noise"]),
    dict(slug="ash-choir", title="Ash Choir", bpm=60, key="C minor",
         moods=["Ambient", "Melancholic", "Cinematic"],
         description="Ghostly vocal-like swells drifting over a frozen landscape.",
         cover="linear-gradient(135deg, #1c1c1c 0%, #4a4a52 50%, #0a0a0a 100%)",
         price_sek=490, stems_price_sek=290, full_sec=302,
         stems=["Choir", "Pads", "Sub", "Air"]),
]


def seed(db: Session) -> None:
    """Insert the placeholder catalog if the database is empty."""
    if db.scalar(select(Track.id).limit(1)) is not None:
        return
    moods = {name: Mood(name=name) for name in sorted({m for t in TRACKS for m in t["moods"]})}
    for t in TRACKS:
        lengths = [("Full", t["full_sec"]), ("60s", 60), ("30s", 30), ("15s", 15), ("Loop", 16)]
        db.add(Track(
            slug=t["slug"], title=t["title"], bpm=t["bpm"], key=t["key"], moods=[moods[m] for m in t["moods"]],
            description=t["description"], cover=t["cover"],
            price_sek=t["price_sek"], stems_price_sek=t["stems_price_sek"],
            extended_price_sek=t["price_sek"] * 3,
            versions=[
                TrackVersion(position=i, label=label, duration_sec=sec,
                             preview_url=f"/previews/{t['slug']}.wav")
                for i, (label, sec) in enumerate(lengths)
            ],
            stems=[Stem(position=i, name=name) for i, name in enumerate(t["stems"])],
        ))
    db.commit()


if __name__ == "__main__":
    from .migrate import run_migrations

    run_migrations()
    with SessionLocal() as db:
        seed(db)
    print("Seeded.")
