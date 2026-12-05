"""Checkout, orders and downloads."""
import os
import secrets
import tempfile
import zipfile
from pathlib import Path

import stripe
from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Request
from fastapi.responses import FileResponse
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from .. import payments
from ..licensing import LICENCES, TERMS_VERSION, new_licence_code, terms_text
from ..db import get_db
from ..models import Order, OrderItem, Stem, Track, TrackVersion
from ..schemas import (
    CheckoutIn, CheckoutOut, DownloadOut, LicenceOut, LicencesOut, OrderItemOut, OrderOut, TermsOut,
)
from ..signing import sign, verify
from ..storage import slugify

router = APIRouter(prefix="/api", tags=["shop"])


@router.post("/checkout", response_model=CheckoutOut)
def checkout(body: CheckoutIn, db: Session = Depends(get_db)):
    """Create a pending order from the cart and return Stripe's payment page URL."""
    if not body.accept_terms:
        raise HTTPException(400, "You need to accept the licence terms.")
    if not body.waive_withdrawal:
        raise HTTPException(400, "You need to agree that delivery starts immediately.")
    if body.terms_version != TERMS_VERSION:
        raise HTTPException(409, "The licence terms have been updated. Please reload the page and review them.")

    wanted = {item.track_id: item for item in body.items}  # dedupe
    if not wanted:
        raise HTTPException(400, "The cart is empty.")
    if len(wanted) > 50:
        raise HTTPException(400, "Too many items.")

    tracks = db.scalars(
        select(Track).where(Track.id.in_(wanted)).options(selectinload(Track.versions), selectinload(Track.stems))
    ).all()
    if len(tracks) != len(wanted):
        raise HTTPException(400, "Some tracks in the cart no longer exist.")

    items = []
    for track in tracks:
        if not track.purchasable:
            raise HTTPException(400, f'"{track.title}" is preview-only and can\'t be bought.')
        choice = wanted[track.id]
        stems = choice.stems and bool(track.stems)
        # Prices come from the database — never from the browser.
        base = track.extended_price_sek if choice.licence == "extended" else track.price_sek
        price = base + (track.stems_price_sek if stems else 0)
        items.append(OrderItem(
            track_id=track.id, include_stems=stems, licence=choice.licence,
            licence_code=new_licence_code(), title=track.title, price_sek=price,
        ))

    order = Order(
        token=secrets.token_urlsafe(24), total_sek=sum(i.price_sek for i in items), items=items,
        terms_version=TERMS_VERSION, withdrawal_waived=True,
    )
    db.add(order)
    db.flush()  # assigns ids without committing

    session = payments.create_checkout_session(order)
    order.stripe_session_id = session.id
    db.commit()
    return CheckoutOut(url=session.url)


@router.get("/orders/{token}", response_model=OrderOut)
def get_order(token: str, db: Session = Depends(get_db)):
    order = _load_order(db, token)
    payments.refresh_from_stripe(db, order)

    items = []
    for item in order.items:
        track = item.track
        downloads = _downloads(order, item) if order.status == "paid" else []
        items.append(OrderItemOut(
            title=item.title, slug=track.slug if track else "", cover=track.cover if track else "",
            licence=item.licence, licence_name=LICENCES[item.licence]["name"], licence_code=item.licence_code,
            include_stems=item.include_stems, price_sek=item.price_sek, downloads=downloads,
        ))
    return OrderOut(
        token=order.token, status=order.status, email=order.email, customer_name=order.customer_name,
        total_sek=order.total_sek, terms_version=order.terms_version, paid_at=order.paid_at, items=items,
    )


@router.get("/licences", response_model=LicencesOut)
def list_licences():
    return LicencesOut(
        terms_version=TERMS_VERSION,
        licences=[LicenceOut(id=key, **value) for key, value in LICENCES.items()],
    )


@router.get("/licences/terms/{version}", response_model=TermsOut)
def get_terms(version: str):
    text = terms_text(version)
    if text is None:
        raise HTTPException(404, "No such terms version.")
    return TermsOut(version=version, text=text)


def _downloads(order: Order, item: OrderItem) -> list[DownloadOut]:
    if item.track is None:
        return []
    base = f"/api/downloads/{order.token}"
    files = [
        DownloadOut(label=v.label, kind="version", url=sign(f"{base}/version/{v.id}"))
        for v in item.track.versions if v.file_path
    ]
    if item.include_stems:
        files += [
            DownloadOut(label=s.name, kind="stem", url=sign(f"{base}/stem/{s.id}"))
            for s in item.track.stems if s.file_path
        ]
    files.append(DownloadOut(label="Everything (zip)", kind="zip", url=sign(f"{base}/zip/{item.id}")))
    return files


@router.get("/downloads/{token}/{kind}/{file_id}")
def download(
    token: str, kind: str, file_id: int, exp: int, sig: str,
    background: BackgroundTasks, db: Session = Depends(get_db),
):
    if not verify(f"/api/downloads/{token}/{kind}/{file_id}", exp, sig):
        raise HTTPException(403, "This download link is invalid or has expired. Reload your order page.")
    order = _load_order(db, token)
    if order.status != "paid":
        raise HTTPException(403, "This order hasn't been paid.")

    if kind == "version":
        version = db.get(TrackVersion, file_id)
        if not version or not version.file_path or not _owns(order, version.track_id):
            raise HTTPException(404, "File not found.")
        return _file(version.file_path, f"{version.track.title} ({version.label})")

    if kind == "stem":
        stem = db.get(Stem, file_id)
        if not stem or not stem.file_path or not _owns(order, stem.track_id, stems=True):
            raise HTTPException(404, "File not found.")
        return _file(stem.file_path, f"{stem.track.title} - {stem.name}")

    if kind == "zip":
        item = next((i for i in order.items if i.id == file_id), None)
        if not item or not item.track:
            raise HTTPException(404, "File not found.")
        path = _build_zip(item)
        background.add_task(path.unlink, missing_ok=True)  # delete the temp zip after sending
        return FileResponse(path, filename=f"{item.title}.zip", media_type="application/zip")

    raise HTTPException(404, "File not found.")


@router.post("/stripe/webhook", include_in_schema=False)
async def stripe_webhook(request: Request, db: Session = Depends(get_db)):
    """Stripe calls this when a payment completes. The signature proves it really is Stripe."""
    secret = os.getenv("STRIPE_WEBHOOK_SECRET")
    if not secret:
        raise HTTPException(503, "STRIPE_WEBHOOK_SECRET is not set.")
    try:
        event = payments.client().construct_event(
            await request.body(), request.headers.get("stripe-signature"), secret
        )
    except (ValueError, stripe.SignatureVerificationError):
        raise HTTPException(400, "Invalid webhook signature.")

    if event.type in ("checkout.session.completed", "checkout.session.async_payment_succeeded"):
        session = event.data.object
        order = db.scalar(select(Order).where(Order.stripe_session_id == session.id))
        if order:
            payments.mark_paid(db, order, session)
    return {"received": True}


# --- helpers ----------------------------------------------------------------

def _load_order(db: Session, token: str) -> Order:
    order = db.scalar(
        select(Order).where(Order.token == token).options(
            selectinload(Order.items).selectinload(OrderItem.track).selectinload(Track.versions),
            selectinload(Order.items).selectinload(OrderItem.track).selectinload(Track.stems),
        )
    )
    if order is None:
        raise HTTPException(404, "Order not found.")
    return order


def _owns(order: Order, track_id: int, stems: bool = False) -> bool:
    return any(i.track_id == track_id and (i.include_stems or not stems) for i in order.items)


def _file(path: str, name: str) -> FileResponse:
    p = Path(path)
    if not p.is_file():
        raise HTTPException(404, "File is missing on the server.")
    return FileResponse(p, filename=f"{name}{p.suffix}")  # sent as an attachment


def _build_zip(item: OrderItem) -> Path:
    track = item.track
    fd, tmp = tempfile.mkstemp(suffix=".zip")
    Path(tmp).unlink()  # only needed the unique name
    folder = slugify(track.title)
    # ZIP_STORED: audio barely compresses, so don't waste time trying.
    with zipfile.ZipFile(tmp, "w", zipfile.ZIP_STORED) as z:
        for v in track.versions:
            if v.file_path and Path(v.file_path).is_file():
                z.write(v.file_path, f"{folder}/{track.title} ({v.label}){Path(v.file_path).suffix}")
        if item.include_stems:
            for s in track.stems:
                if s.file_path and Path(s.file_path).is_file():
                    z.write(s.file_path, f"{folder}/Stems/{s.name}{Path(s.file_path).suffix}")
    return Path(tmp)
