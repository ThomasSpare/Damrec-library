"""Database tables (SQLAlchemy ORM)."""
from sqlalchemy import Column, ForeignKey, String, Table
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .db import Base

# Many-to-many link table: a track has many moods, a mood belongs to many tracks.
track_moods = Table(
    "track_moods",
    Base.metadata,
    Column("track_id", ForeignKey("tracks.id", ondelete="CASCADE"), primary_key=True),
    Column("mood_id", ForeignKey("moods.id", ondelete="CASCADE"), primary_key=True),
)


class Mood(Base):
    __tablename__ = "moods"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(40), unique=True)


class Track(Base):
    __tablename__ = "tracks"

    id: Mapped[int] = mapped_column(primary_key=True)
    slug: Mapped[str] = mapped_column(String(120), unique=True, index=True)
    title: Mapped[str] = mapped_column(String(200))
    bpm: Mapped[int]
    key: Mapped[str] = mapped_column(String(20))
    description: Mapped[str] = mapped_column(default="")
    cover: Mapped[str] = mapped_column(default="")
    price_sek: Mapped[int]
    stems_price_sek: Mapped[int]

    moods: Mapped[list[Mood]] = relationship(secondary=track_moods, order_by=Mood.name)
    versions: Mapped[list["TrackVersion"]] = relationship(
        back_populates="track", cascade="all, delete-orphan", order_by="TrackVersion.position"
    )
    stems: Mapped[list["Stem"]] = relationship(
        back_populates="track", cascade="all, delete-orphan", order_by="Stem.position"
    )


class TrackVersion(Base):
    __tablename__ = "track_versions"

    id: Mapped[int] = mapped_column(primary_key=True)
    track_id: Mapped[int] = mapped_column(ForeignKey("tracks.id"))
    position: Mapped[int] = mapped_column(default=0)
    label: Mapped[str] = mapped_column(String(20))  # Full, 60s, 30s, 15s, Loop
    duration_sec: Mapped[int]
    preview_url: Mapped[str]  # public, low-quality preview
    file_path: Mapped[str | None] = mapped_column(default=None)  # private master file (never served)

    track: Mapped[Track] = relationship(back_populates="versions")


class Stem(Base):
    __tablename__ = "stems"

    id: Mapped[int] = mapped_column(primary_key=True)
    track_id: Mapped[int] = mapped_column(ForeignKey("tracks.id"))
    position: Mapped[int] = mapped_column(default=0)
    name: Mapped[str] = mapped_column(String(60))
    file_path: Mapped[str | None] = mapped_column(default=None)  # private master file (never served)

    track: Mapped[Track] = relationship(back_populates="stems")
