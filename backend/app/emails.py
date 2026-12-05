"""Sending email through SendGrid's REST API (no SDK, so switching provider = rewriting send_email).

  SENDGRID_API_KEY   a key with only the "Mail Send" permission
  EMAIL_FROM         default: DAMREC Library <library@damrec.se>  (domain must be authenticated in SendGrid)
  EMAIL_REPLY_TO     optional: where replies go, e.g. your own inbox
  SALE_NOTIFY_EMAIL  optional: get an email for every sale

Without SENDGRID_API_KEY, emails are printed to the log instead — handy in development.
"""
import logging
import os
from dataclasses import dataclass
from email.utils import parseaddr

import httpx

log = logging.getLogger("uvicorn.error")  # shows up in the uvicorn/fastapi dev output

SENDGRID_URL = "https://api.sendgrid.com/v3/mail/send"


@dataclass
class Email:
    to: str
    subject: str
    text: str
    html: str


def send_email(email: Email) -> None:
    """Meant to run as a FastAPI background task: never raises, only logs."""
    key = os.getenv("SENDGRID_API_KEY")
    if not key:
        log.info("[email not sent: SENDGRID_API_KEY unset]\nTo: %s\nSubject: %s\n\n%s", email.to, email.subject, email.text)
        return

    from_name, from_addr = parseaddr(os.getenv("EMAIL_FROM", "DAMREC Library <library@damrec.se>"))
    payload = {
        "personalizations": [{"to": [{"email": email.to}]}],
        "from": {"email": from_addr, "name": from_name or "DAMREC Library"},
        "subject": email.subject,
        "content": [
            {"type": "text/plain", "value": email.text},
            {"type": "text/html", "value": email.html},
        ],
        # These emails contain secret download links: don't route them through
        # SendGrid's click-tracking redirect, and don't add a tracking pixel.
        "tracking_settings": {
            "click_tracking": {"enable": False, "enable_text": False},
            "open_tracking": {"enable": False},
        },
    }
    if reply_to := os.getenv("EMAIL_REPLY_TO"):
        payload["reply_to"] = {"email": reply_to}

    try:
        response = httpx.post(SENDGRID_URL, json=payload, headers={"Authorization": f"Bearer {key}"}, timeout=15)
    except httpx.HTTPError as exc:
        log.error("Email to %s failed: %s", email.to, exc)
        return
    if response.status_code >= 300:
        log.error("SendGrid rejected email to %s (%s): %s", email.to, response.status_code, response.text[:500])
