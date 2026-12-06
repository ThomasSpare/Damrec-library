"""Database tables (SQLAlchemy ORM)."""
from datetime import date, datetime, timezone

from sqlalchemy import Column, DateTime, ForeignKey, String, Table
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
    price_sek: Mapped[int]  # Standard licence, all versions
    extended_price_sek: Mapped[int]  # Extended licence, all versions
    stems_price_sek: Mapped[int]

    moods: Mapped[list[Mood]] = relationship(secondary=track_moods, order_by=Mood.name)
    versions: Mapped[list["TrackVersion"]] = relationship(
        back_populates="track", cascade="all, delete-orphan", order_by="TrackVersion.position"
    )
    stems: Mapped[list["Stem"]] = relationship(
        back_populates="track", cascade="all, delete-orphan", order_by="Stem.position"
    )

    @property
    def purchasable(self) -> bool:
        """Only tracks with an uploaded master can be sold (the placeholders can't)."""
        return any(v.file_path for v in self.versions)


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


def _now() -> datetime:
    return datetime.now(timezone.utc)


class Order(Base):
    """A purchase. `token` is the secret in the buyer's download link: /order/<token>."""

    __tablename__ = "orders"

    id: Mapped[int] = mapped_column(primary_key=True)
    token: Mapped[str] = mapped_column(String(64), unique=True, index=True)
    status: Mapped[str] = mapped_column(String(20), default="pending")  # pending | paid
    email: Mapped[str | None] = mapped_column(String(320), default=None)
    customer_name: Mapped[str | None] = mapped_column(String(200), default=None)
    total_sek: Mapped[int]
    # What the buyer agreed to at checkout.
    terms_version: Mapped[str] = mapped_column(String(20))
    accepted_terms_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)
    withdrawal_waived: Mapped[bool] = mapped_column(default=False)
    stripe_session_id: Mapped[str | None] = mapped_column(String(255), default=None, index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)
    paid_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), default=None)

    items: Mapped[list["OrderItem"]] = relationship(back_populates="order", cascade="all, delete-orphan")


class OrderItem(Base):
    __tablename__ = "order_items"

    id: Mapped[int] = mapped_column(primary_key=True)
    order_id: Mapped[int] = mapped_column(ForeignKey("orders.id", ondelete="CASCADE"))
    track_id: Mapped[int] = mapped_column(ForeignKey("tracks.id"))
    include_stems: Mapped[bool] = mapped_column(default=False)
    licence: Mapped[str] = mapped_column(String(20), default="standard")  # standard | extended
    licence_code: Mapped[str] = mapped_column(String(20), unique=True)  # e.g. DMR-7KQ2M9XA
    # Snapshots: what the buyer saw and paid, even if you change the track later.
    title: Mapped[str] = mapped_column(String(200))
    price_sek: Mapped[int]

    order: Mapped[Order] = relationship(back_populates="items")
    track: Mapped[Track] = relationship()


class AnalyticsEvent(Base):
    """A page view or a preview play, recorded without cookies and without storing IP addresses.

    `visitor` is a hash of (daily random salt + IP + browser), so the same person counts once
    per day, but can't be followed across days or identified (the salt is deleted the next day).
    """

    __tablename__ = "analytics_events"

    id: Mapped[int] = mapped_column(primary_key=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now, index=True)
    kind: Mapped[str] = mapped_column(String(20), default="pageview")  # pageview | play | complete
    visitor: Mapped[str] = mapped_column(String(32), index=True)
    path: Mapped[str] = mapped_column(String(300))
    entry: Mapped[bool] = mapped_column(default=False)  # first page of a visit (a new browser tab session)
    # Plays: which track and version.
    track: Mapped[str | None] = mapped_column(String(120), default=None)  # slug
    track_title: Mapped[str | None] = mapped_column(String(200), default=None)
    version: Mapped[str | None] = mapped_column(String(20), default=None)
    # Where the visit came from (only set on entry pages).
    source: Mapped[str | None] = mapped_column(String(100), default=None)  # "Google", "Instagram", "damrec.se"…
    referrer: Mapped[str | None] = mapped_column(String(500), default=None)  # host + path, no query string
    utm_source: Mapped[str | None] = mapped_column(String(100), default=None)
    utm_medium: Mapped[str | None] = mapped_column(String(100), default=None)
    utm_campaign: Mapped[str | None] = mapped_column(String(100), default=None)
    # Where the visitor is (looked up from the IP address, which is then thrown away).
    country: Mapped[str | None] = mapped_column(String(2), default=None)  # ISO code: "SE"
    region: Mapped[str | None] = mapped_column(String(100), default=None)
    city: Mapped[str | None] = mapped_column(String(100), default=None)
    # What they use.
    browser: Mapped[str | None] = mapped_column(String(40), default=None)
    os: Mapped[str | None] = mapped_column(String(40), default=None)
    device: Mapped[str | None] = mapped_column(String(20), default=None)  # desktop | mobile | tablet
    language: Mapped[str | None] = mapped_column(String(20), default=None)
    screen_width: Mapped[int | None] = mapped_column(default=None)


class AnalyticsSalt(Base):
    """One random salt per day for the visitor hash; old ones are deleted."""

    __tablename__ = "analytics_salts"

    day: Mapped[date] = mapped_column(primary_key=True)
    salt: Mapped[str] = mapped_column(String(64))


class IgnoredIp(Base):
    """Visits from these addresses aren't recorded (your own)."""

    __tablename__ = "analytics_ignored_ips"

    ip: Mapped[str] = mapped_column(String(64), primary_key=True)
    label: Mapped[str] = mapped_column(String(100), default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)
