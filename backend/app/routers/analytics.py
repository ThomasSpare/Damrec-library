"""Analytics API.

POST /api/nav              the Angular app reports page views and plays (public)
GET  /api/admin/analytics  statistics for the admin page
     /api/admin/analytics/ignored-ips   your own IPs, which aren't recorded

The endpoint is called /api/nav, not /collect or /track: ad blockers block those names.
"""
import os
from datetime import datetime, timedelta, timezone
from typing import Literal
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response
from pydantic import Field
from sqlalchemy import ColumnElement, desc, func, select
from sqlalchemy.orm import Session

from .. import analytics
from ..auth import require_admin
from ..db import get_db
from ..models import AnalyticsEvent as Ev
from ..models import IgnoredIp, Track
from ..schemas import ApiModel

router = APIRouter(tags=["analytics"])

# Days on the chart are calendar days in this time zone.
TZ = ZoneInfo(os.getenv("ANALYTICS_TZ", "Europe/Stockholm"))


def _client_ip(request: Request) -> str | None:
    # Behind Railway's proxy, uvicorn --proxy-headers puts the visitor's IP here.
    return request.client.host if request.client else None


class EventIn(ApiModel):
    kind: Literal["pageview", "play", "complete"] = "pageview"
    path: str = Field(max_length=2000)
    entry: bool = False
    referrer: str | None = Field(default=None, max_length=2000)
    utm_source: str | None = Field(default=None, max_length=200)
    utm_medium: str | None = Field(default=None, max_length=200)
    utm_campaign: str | None = Field(default=None, max_length=200)
    language: str | None = Field(default=None, max_length=50)
    screen_width: int | None = Field(default=None, ge=0, le=20000)
    track: str | None = Field(default=None, max_length=120)  # slug, for plays
    version: str | None = Field(default=None, max_length=40)


def _short(value: str | None, n: int) -> str | None:
    value = (value or "").strip()
    return value[:n] or None


@router.post("/api/nav", status_code=204)
def record(event: EventIn, request: Request, db: Session = Depends(get_db)) -> Response:
    """Always answers 204, even when the event is ignored: nothing to learn from probing it."""
    ua = request.headers.get("user-agent", "")
    ip = _client_ip(request)
    if not ua or analytics.BOT_RE.search(ua) or analytics.is_ignored(db, ip):
        return Response(status_code=204)

    track_title = version = None
    if event.kind != "pageview":
        track = db.scalar(select(Track).where(Track.slug == event.track))
        if not track:
            return Response(status_code=204)
        track_title = track.title
        version = next((v.label for v in track.versions if v.label == event.version), None)

    row = Ev(
        kind=event.kind,
        visitor=analytics.visitor_id(db, ip or "", ua),
        path=analytics.clean_path(event.path),
        track=event.track if track_title else None,
        track_title=track_title,
        version=version,
        language=_short(event.language, 20),
        screen_width=event.screen_width,
    )
    row.browser, row.os, row.device = analytics.parse_user_agent(ua)
    row.country, row.region, row.city = analytics.locate(ip)

    if event.kind == "pageview" and event.entry:
        own_host = request.headers.get("host", "").split(":")[0]
        ref_host, row.referrer = analytics.clean_referrer(event.referrer, own_host)
        row.entry = True
        row.utm_source = _short(event.utm_source, 100)
        row.utm_medium = _short(event.utm_medium, 100)
        row.utm_campaign = _short(event.utm_campaign, 100)
        row.source = analytics.classify_source(ref_host, row.utm_source, ua)

    db.add(row)
    db.commit()
    return Response(status_code=204)


# --- statistics ---------------------------------------------------------------------

admin = APIRouter(prefix="/api/admin/analytics", tags=["analytics"], dependencies=[Depends(require_admin)])


def _aware(dt: datetime) -> datetime:
    return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)  # SQLite returns naive UTC


@admin.get("")
def stats(days: int = Query(30, ge=1, le=400), db: Session = Depends(get_db)) -> dict:
    now = datetime.now(TZ)
    first_day = now.date() - timedelta(days=days - 1)
    since = datetime.combine(first_day, datetime.min.time(), TZ).astimezone(timezone.utc)
    in_range = Ev.created_at >= since
    pageview, play, entry = Ev.kind == "pageview", Ev.kind == "play", Ev.entry.is_(True)

    def count(*where: ColumnElement, distinct_visitors: bool = False) -> int:
        what = func.count(func.distinct(Ev.visitor)) if distinct_visitors else func.count(Ev.id)
        return db.scalar(select(what).where(in_range, *where)) or 0

    def top(*columns, where: tuple = (), visitors: bool = False, limit: int = 25) -> list[dict]:
        """Most common values of `columns`: counted as events, or as distinct visitors."""
        n = func.count(func.distinct(Ev.visitor)) if visitors else func.count(Ev.id)
        rows = db.execute(
            select(*columns, n.label("n"))
            .where(in_range, columns[0].is_not(None), *where)
            .group_by(*columns).order_by(desc("n")).limit(limit)
        ).all()
        return [{"values": list(r[:-1]), "count": r[-1]} for r in rows]

    # Per day, in local time.
    daily = {first_day + timedelta(days=i): {"pageviews": 0, "visitors": set(), "plays": 0} for i in range(days)}
    for created, kind, visitor in db.execute(select(Ev.created_at, Ev.kind, Ev.visitor).where(in_range)):
        day = daily.get(_aware(created).astimezone(TZ).date())
        if day is None:
            continue
        day["visitors"].add(visitor)
        if kind == "pageview":
            day["pageviews"] += 1
        elif kind == "play":
            day["plays"] += 1

    # Plays and full listens per track.
    completes = {r["values"][0]: r["count"] for r in top(Ev.track, where=(Ev.kind == "complete",), limit=1000)}
    tracks = []
    for r in top(Ev.track_title, Ev.track, where=(play,), limit=100):
        title, slug = r["values"]
        tracks.append({
            "values": [title, slug],
            "count": r["count"],
            "listeners": count(play, Ev.track == slug, distinct_visitors=True),
            "completes": completes.get(slug, 0),
        })

    recent = db.scalars(select(Ev).where(in_range).order_by(Ev.id.desc()).limit(60)).all()

    return {
        "days": days,
        "geoip": analytics._geo_reader() is not None,
        "totals": {
            "visitors": count(distinct_visitors=True),
            "visits": count(pageview, entry),
            "pageviews": count(pageview),
            "plays": count(play),
            "completes": count(Ev.kind == "complete"),
            "listeners": count(play, distinct_visitors=True),
        },
        "daily": [
            {"date": d.isoformat(), "pageviews": v["pageviews"], "visitors": len(v["visitors"]), "plays": v["plays"]}
            for d, v in daily.items()
        ],
        "sources": top(Ev.source, where=(entry,)),
        "referrers": top(Ev.referrer, where=(entry,)),
        "campaigns": top(Ev.utm_campaign, Ev.utm_source, Ev.utm_medium, where=(entry,)),
        "countries": top(Ev.country, visitors=True, limit=100),
        "regions": top(Ev.region, Ev.country, visitors=True),
        "cities": top(Ev.city, Ev.country, visitors=True, limit=50),
        "pages": top(Ev.path, where=(pageview,)),
        "entryPages": top(Ev.path, where=(entry,)),
        "tracks": tracks,
        "versions": top(Ev.version, where=(play,)),
        "browsers": top(Ev.browser, visitors=True),
        "os": top(Ev.os, visitors=True),
        "devices": top(Ev.device, visitors=True),
        "languages": top(Ev.language, visitors=True),
        "recent": [
            {
                "at": _aware(e.created_at).isoformat(), "kind": e.kind, "path": e.path, "entry": e.entry,
                "source": e.source, "referrer": e.referrer, "trackTitle": e.track_title, "version": e.version,
                "country": e.country, "city": e.city, "browser": e.browser, "os": e.os, "device": e.device,
                "visitor": e.visitor[:6],
            }
            for e in recent
        ],
    }


# --- your own IPs -------------------------------------------------------------------------

class IgnoreIn(ApiModel):
    ip: str | None = Field(default=None, max_length=64)  # empty: the IP you're visiting from now
    label: str = Field(default="", max_length=100)


@admin.get("/ignored-ips")
def ignored_ips(request: Request, db: Session = Depends(get_db)) -> dict:
    current = _client_ip(request)
    rows = db.scalars(select(IgnoredIp).order_by(IgnoredIp.created_at)).all()
    return {
        "current": current,
        "currentIgnored": analytics.is_ignored(db, current),
        "ips": [{"ip": r.ip, "label": r.label, "createdAt": _aware(r.created_at).isoformat()} for r in rows],
    }


@admin.post("/ignored-ips", status_code=201)
def ignore_ip(body: IgnoreIn, request: Request, db: Session = Depends(get_db)) -> dict:
    ip = (body.ip or "").strip() or _client_ip(request)
    try:
        network = analytics.ip_network(ip or "")
    except ValueError:
        raise HTTPException(400, f"Not a valid IP address: {ip}")
    if not db.get(IgnoredIp, network):
        db.add(IgnoredIp(ip=network, label=body.label.strip()))
        db.commit()
    return {"ip": network}


@admin.delete("/ignored-ips", status_code=204)
def unignore_ip(ip: str, db: Session = Depends(get_db)) -> Response:
    row = db.get(IgnoredIp, ip)
    if row:
        db.delete(row)
        db.commit()
    return Response(status_code=204)
