"""The content of the shop's emails. Everything user-supplied is HTML-escaped."""
import os
from html import escape

from .emails import Email
from .models import Order
from .payments import FRONTEND_URL


def _order_url(order: Order) -> str:
    return f"{FRONTEND_URL}/order/{order.token}"


def _layout(body_html: str) -> str:
    """Simple, table-free layout with inline styles: what email clients handle best."""
    return f"""<!doctype html>
<html><body style="margin:0;padding:0;background:#f4f4f5;">
<div style="max-width:560px;margin:0 auto;padding:32px 24px;font-family:-apple-system,Segoe UI,Helvetica,Arial,sans-serif;color:#18181b;line-height:1.5;">
  <p style="margin:0 0 24px;font-weight:700;letter-spacing:0.2em;font-size:14px;">DAMREC <span style="font-weight:300;color:#71717a;letter-spacing:0.05em;">library</span></p>
  <div style="background:#ffffff;border-radius:12px;padding:28px;">{body_html}</div>
  <p style="margin:24px 0 0;font-size:12px;color:#71717a;">DAMREC · <a href="https://damrec.se" style="color:#71717a;">damrec.se</a></p>
</div>
</body></html>"""


def _button(url: str, label: str) -> str:
    return (
        f'<p style="margin:24px 0;"><a href="{escape(url)}" style="display:inline-block;background:#18181b;'
        f'color:#ffffff;text-decoration:none;padding:12px 22px;border-radius:8px;font-weight:600;">{escape(label)}</a></p>'
    )


def _items_html(order: Order) -> str:
    rows = []
    for item in order.items:
        cert = f"{_order_url(order)}/licence/{item.licence_code}"
        extra = " + stems" if item.include_stems else ""
        rows.append(
            f'<li style="margin:0 0 10px;"><strong>{escape(item.title)}</strong><br>'
            f'<span style="color:#71717a;font-size:14px;">{escape(item.licence.capitalize())} licence{extra} · '
            f'{item.price_sek} kr · <a href="{escape(cert)}" style="color:#18181b;">licence {escape(item.licence_code)}</a>'
            f"</span></li>"
        )
    return f'<ul style="padding-left:18px;margin:16px 0;">{"".join(rows)}</ul>'


def _items_text(order: Order) -> str:
    return "\n".join(
        f"- {item.title}: {item.licence.capitalize()} licence{' + stems' if item.include_stems else ''}, "
        f"{item.price_sek} kr, licence {item.licence_code}\n  Certificate: {_order_url(order)}/licence/{item.licence_code}"
        for item in order.items
    )


def order_confirmation(order: Order) -> Email:
    greeting = f"Hi {order.customer_name}," if order.customer_name else "Hi,"
    url = _order_url(order)
    html = f"""
  <h1 style="margin:0 0 12px;font-size:22px;font-weight:600;">Your music is ready</h1>
  <p style="margin:0;">{escape(greeting)}</p>
  <p>Thank you for your purchase. Download your files and licence certificates here:</p>
  {_button(url, "Download your files")}
  {_items_html(order)}
  <p style="margin:16px 0 0;">Total: <strong>{order.total_sek} kr</strong></p>
  <p style="font-size:13px;color:#71717a;margin:20px 0 0;">Keep this email: the link above is your personal download page.
  Anyone with the link can download the files, so don't share it.</p>"""
    text = f"""{greeting}

Thank you for your purchase. Download your files and licence certificates here:
{url}

{_items_text(order)}

Total: {order.total_sek} kr

Keep this email: the link above is your personal download page. Anyone with the link can download the files, so don't share it.

DAMREC · damrec.se"""
    return Email(to=order.email or "", subject="Your DAMREC music is ready to download", text=text, html=_layout(html))


def download_links(email: str, orders: list[Order]) -> Email:
    """'Lost your link?' — every paid order for this address."""
    links_html = "".join(
        f'<li style="margin:0 0 12px;"><a href="{escape(_order_url(o))}" style="color:#18181b;font-weight:600;">'
        f'Order from {o.paid_at:%Y-%m-%d}</a><br><span style="color:#71717a;font-size:14px;">'
        f'{escape(", ".join(i.title for i in o.items))}</span></li>'
        for o in orders
    )
    links_text = "\n".join(f"- {o.paid_at:%Y-%m-%d} ({', '.join(i.title for i in o.items)}): {_order_url(o)}" for o in orders)
    html = f"""
  <h1 style="margin:0 0 12px;font-size:22px;font-weight:600;">Your download links</h1>
  <p>Here are the download pages for your DAMREC orders:</p>
  <ul style="padding-left:18px;margin:16px 0;">{links_html}</ul>
  <p style="font-size:13px;color:#71717a;margin:20px 0 0;">Didn't ask for this? You can ignore this email.</p>"""
    text = f"""Here are the download pages for your DAMREC orders:

{links_text}

Didn't ask for this? You can ignore this email.

DAMREC · damrec.se"""
    return Email(to=email, subject="Your DAMREC download links", text=text, html=_layout(html))


def sale_notification(order: Order) -> Email | None:
    to = os.getenv("SALE_NOTIFY_EMAIL")
    if not to:
        return None
    buyer = f"{order.customer_name or 'Someone'} ({order.email or 'no email'})"
    html = f"""
  <h1 style="margin:0 0 12px;font-size:22px;font-weight:600;">New sale: {order.total_sek} kr</h1>
  <p>{escape(buyer)} bought:</p>
  {_items_html(order)}"""
    text = f"New sale: {order.total_sek} kr\n\n{buyer} bought:\n{_items_text(order)}"
    return Email(to=to, subject=f"New sale: {order.total_sek} kr", text=text, html=_layout(html))
