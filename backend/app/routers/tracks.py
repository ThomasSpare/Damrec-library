from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import or_, select
from sqlalchemy.orm import Session, selectinload

from ..db import get_db
from ..models import Mood, Track, track_moods
from ..schemas import TrackOut

router = APIRouter(prefix="/api", tags=["tracks"])


def _with_children():
    return select(Track).options(
        selectinload(Track.moods), selectinload(Track.versions), selectinload(Track.stems)
    )


@router.get("/tracks", response_model=list[TrackOut])
def list_tracks(
    q: str | None = Query(None, max_length=100, description="Search title and description"),
    mood: str | None = Query(None, max_length=40),
    bpm_min: int | None = Query(None, alias="bpmMin", ge=0, le=300),
    bpm_max: int | None = Query(None, alias="bpmMax", ge=0, le=300),
    db: Session = Depends(get_db),
):
    stmt = _with_children().order_by(Track.id)
    if q:
        stmt = stmt.where(
            or_(Track.title.icontains(q, autoescape=True), Track.description.icontains(q, autoescape=True))
        )
    if mood:
        stmt = stmt.where(Track.moods.any(Mood.name == mood))
    if bpm_min is not None:
        stmt = stmt.where(Track.bpm >= bpm_min)
    if bpm_max is not None:
        stmt = stmt.where(Track.bpm <= bpm_max)
    return db.scalars(stmt).all()


@router.get("/tracks/{slug}", response_model=TrackOut)
def get_track(slug: str, db: Session = Depends(get_db)):
    track = db.scalar(_with_children().where(Track.slug == slug))
    if track is None:
        raise HTTPException(status_code=404, detail="Track not found")
    return track


@router.get("/moods", response_model=list[str])
def list_moods(db: Session = Depends(get_db)):
    """Moods that are used by at least one track, alphabetically."""
    return db.scalars(select(Mood.name).join(track_moods).distinct().order_by(Mood.name)).all()
