"""Stripe integration. Configure with environment variables:

  STRIPE_SECRET_KEY      sk_test_… (test mode) — from dashboard.stripe.com → Developers → API keys
  STRIPE_WEBHOOK_SECRET  whsec_…   — from `stripe listen` locally, or the webhook settings in production
  FRONTEND_URL           where Stripe sends buyers back to (default http://localhost:4200)
"""
import os
from datetime import datetime, timezone

import stripe
from fastapi import HTTPException
from sqlalchemy import update
from sqlalchemy.orm import Session

from .models import Order

FRONTEND_URL = os.getenv("FRONTEND_URL", "http://localhost:4200").rstrip("/")


def client() -> stripe.StripeClient:
    key = os.getenv("STRIPE_SECRET_KEY")
    if not key:
        raise HTTPException(503, "Payments are not configured: set STRIPE_SECRET_KEY.")
    return stripe.StripeClient(key)


def create_checkout_session(order: Order) -> stripe.checkout.Session:
    return client().v1.checkout.sessions.create(params={
        "mode": "payment",
        "line_items": [
            {
                "quantity": 1,
                "price_data": {
                    "currency": "sek",
                    "unit_amount": item.price_sek * 100,  # Stripe counts in öre
                    "product_data": {
                        "name": f"{item.title} — {item.licence.capitalize()} licence"
                        + (", all versions + stems" if item.include_stems else ", all versions"),
                    },
                },
            }
            for item in order.items
        ],
        # {CHECKOUT_SESSION_ID} is filled in by Stripe.
        "success_url": f"{FRONTEND_URL}/order/{order.token}?session_id={{CHECKOUT_SESSION_ID}}",
        "cancel_url": f"{FRONTEND_URL}/cart",
        "client_reference_id": order.token,
        "metadata": {"order_token": order.token},
    })


def mark_paid(db: Session, order: Order, session) -> bool:
    """Mark the order paid. Returns True only for the one call that actually changed it.

    Stripe may notify more than once, and the order page checks too — possibly at the same
    moment. A conditional UPDATE (… WHERE status = 'pending') is atomic in the database, so
    exactly one caller "wins" and sends the confirmation email.
    """
    if order.status == "paid" or session.payment_status != "paid":
        return False
    details = getattr(session, "customer_details", None)
    result = db.execute(
        update(Order)
        .where(Order.id == order.id, Order.status == "pending")
        .values(
            status="paid",
            paid_at=datetime.now(timezone.utc),
            email=getattr(details, "email", None),
            customer_name=getattr(details, "name", None),
        )
    )
    db.commit()
    db.refresh(order)
    return result.rowcount == 1


def refresh_from_stripe(db: Session, order: Order) -> bool:
    """Fallback if the webhook hasn't arrived (e.g. no `stripe listen` running locally)."""
    if order.status == "paid" or not order.stripe_session_id or not os.getenv("STRIPE_SECRET_KEY"):
        return False
    try:
        session = client().v1.checkout.sessions.retrieve(order.stripe_session_id)
    except stripe.StripeError:
        return False
    return mark_paid(db, order, session)
