"""Checkout, orders and downloads."""
import os
import secrets
import time
import shutil
import tempfile
from pathlib import Path

import stripe
from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Request
from fastapi.responses import FileResponse
from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from .. import order_emails, payments
from ..emails import send_email
from ..licensing import LICENCES, TERMS_VERSION, new_licence_code, terms_text
from ..db import get_db
from ..models import Order, OrderItem, Stem, Track, TrackVersion
from ..schemas import (
    CheckoutIn, CheckoutOut, DownloadOut, LicenceOut, LicencesOut, OrderItemOut, OrderOut, ResendLinksIn,
    TermsOut,
)
from ..signing import sign, verify
from ..storage import build_zip_from_storage, storage, zip_key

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
def get_order(token: str, background: BackgroundTasks, db: Session = Depends(get_db)):
    order = _load_order(db, token)
    if payments.refresh_from_stripe(db, order):
        _send_paid_emails(order, background)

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
        name = f"{version.track.title} ({version.label}){Path(version.file_path).suffix}"
        return storage.download_response(version.file_path, name)

    if kind == "stem":
        stem = db.get(Stem, file_id)
        if not stem or not stem.file_path or not _owns(order, stem.track_id, stems=True):
            raise HTTPException(404, "File not found.")
        name = f"{stem.track.title} - {stem.name}{Path(stem.file_path).suffix}"
        return storage.download_response(stem.file_path, name)

    if kind == "zip":
        item = next((i for i in order.items if i.id == file_id), None)
        if not item or not item.track:
            raise HTTPException(404, "File not found.")
        key = zip_key(item.track.slug, item.include_stems and bool(item.track.stems))
        if storage.exists(key):
            return storage.download_response(key, f"{item.title}.zip")
        # Tracks uploaded before zips were prebuilt: assemble one now.
        work = Path(tempfile.mkdtemp())
        background.add_task(shutil.rmtree, work, ignore_errors=True)  # clean up after sending
        zip_path = build_zip_from_storage(item.track, item.include_stems, work)
        return FileResponse(zip_path, filename=f"{item.title}.zip", media_type="application/zip")

    raise HTTPException(404, "File not found.")


@router.post("/stripe/webhook", include_in_schema=False)
async def stripe_webhook(request: Request, background: BackgroundTasks, db: Session = Depends(get_db)):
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
        if order and payments.mark_paid(db, order, session):
            _send_paid_emails(order, background)
    return {"received": True}


@router.post("/orders/resend-links", status_code=202)
def resend_links(body: ResendLinksIn, background: BackgroundTasks, db: Session = Depends(get_db)):
    """'Lost your download link?' Always answers the same, so it can't reveal who has bought."""
    email = body.email.strip().lower()
    now = time.monotonic()
    last = _last_resend.get(email)
    if last is None or now - last > RESEND_COOLDOWN_SEC:
        orders = db.scalars(
            select(Order)
            .where(func.lower(Order.email) == email, Order.status == "paid")
            .order_by(Order.paid_at.desc())
            .options(selectinload(Order.items))
        ).all()
        if orders:
            _last_resend[email] = now
            background.add_task(send_email, order_emails.download_links(email, list(orders)))
    return {"message": "If there are orders for that address, we've emailed the download links."}


# --- helpers ----------------------------------------------------------------

# Simple in-memory throttle: one "resend" email per address per 5 minutes (per server process).
RESEND_COOLDOWN_SEC = 5 * 60
_last_resend: dict[str, float] = {}


def _send_paid_emails(order: Order, background: BackgroundTasks) -> None:
    """Build the emails now (while the DB session is open), send them after the response."""
    if order.email:
        background.add_task(send_email, order_emails.order_confirmation(order))
    if notification := order_emails.sale_notification(order):
        background.add_task(send_email, notification)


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
