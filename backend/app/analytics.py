"""Privacy-friendly analytics: no cookies, and IP addresses are never stored.

For each event the server:
  1. looks up country/region/city from the IP in a local GeoIP database (DB-IP City Lite),
  2. turns IP + browser into an anonymous daily visitor id (hash with a salt that's deleted
     after a day, so nobody, not even you, can link visits across days or back to a person),
  3. forgets the IP.

The GeoIP database is downloaded at Docker build time (scripts/fetch_geoip.py). Without it
everything still works, just without locations. DB-IP Lite is CC BY 4.0: the analytics page
shows the required "IP Geolocation by DB-IP" credit.

  GEOIP_DB                 path to the .mmdb file (default: backend/geoip/dbip-city-lite.mmdb)
  ANALYTICS_RETENTION_DAYS events older than this are deleted (default 400)
"""
import hashlib
import ipaddress
import logging
import os
import re
import secrets
from datetime import date, datetime, timedelta, timezone
from functools import cache
from pathlib import Path
from urllib.parse import urlsplit

from sqlalchemy import delete, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from .models import AnalyticsEvent, AnalyticsSalt, IgnoredIp

log = logging.getLogger("uvicorn.error")

GEOIP_DB = Path(os.getenv("GEOIP_DB", Path(__file__).resolve().parent.parent / "geoip" / "dbip-city-lite.mmdb"))
RETENTION_DAYS = int(os.getenv("ANALYTICS_RETENTION_DAYS", "400"))


# --- location -----------------------------------------------------------------

@cache
def _geo_reader():
    if not GEOIP_DB.is_file():
        log.warning("Analytics: no GeoIP database at %s, so visitor locations are unknown", GEOIP_DB)
        return None
    import maxminddb

    return maxminddb.open_database(str(GEOIP_DB))  # memory-mapped: fast, little RAM


def locate(ip: str | None) -> tuple[str | None, str | None, str | None]:
    """IP → (country code, region, city)."""
    reader = _geo_reader()
    if not reader or not ip:
        return None, None, None
    try:
        rec = reader.get(ip)
    except ValueError:  # not an IP address
        return None, None, None
    if not isinstance(rec, dict):
        return None, None, None

    def name(part) -> str | None:
        return part.get("names", {}).get("en") if isinstance(part, dict) else None

    subdivisions = rec.get("subdivisions") or [None]
    return (rec.get("country") or {}).get("iso_code"), name(subdivisions[0]), name(rec.get("city"))


# --- browser / OS / device ------------------------------------------------------

BOT_RE = re.compile(
    r"bot|crawl|spider|slurp|headless|lighthouse|pingdom|uptime|monitor|preview|externalhit|"
    r"python-|curl|wget|httpclient|axios|node-fetch|go-http|java/",
    re.IGNORECASE,
)

# Order matters: Edge and Opera also say "Chrome", Chrome also says "Safari".
_BROWSERS = [
    ("Instagram app", r"Instagram"),
    ("Facebook app", r"FBAN|FBAV|FB_IAB"),
    ("TikTok app", r"musical_ly|BytedanceWebview|TikTok"),
    ("LinkedIn app", r"LinkedInApp"),
    ("Edge", r"Edg(e|A|iOS)?/"),
    ("Opera", r"OPR/|Opera"),
    ("Samsung Internet", r"SamsungBrowser"),
    ("Firefox", r"Firefox|FxiOS"),
    ("Chrome", r"Chrome|CriOS"),
    ("Safari", r"Safari"),
]
_OSES = [
    ("iOS", r"iPhone|iPod"),
    ("iPadOS", r"iPad"),
    ("Android", r"Android"),
    ("Windows", r"Windows"),
    ("ChromeOS", r"CrOS"),
    ("macOS", r"Macintosh|Mac OS X"),
    ("Linux", r"Linux"),
]


def parse_user_agent(ua: str) -> tuple[str | None, str | None, str]:
    """→ (browser, os, device)."""
    browser = next((n for n, rx in _BROWSERS if re.search(rx, ua)), None)
    os_name = next((n for n, rx in _OSES if re.search(rx, ua)), None)
    if os_name == "iPadOS" or (os_name == "Android" and "Mobile" not in ua) or "Tablet" in ua:
        device = "tablet"
    elif os_name in ("iOS", "Android") or "Mobi" in ua:
        device = "mobile"
    else:
        device = "desktop"
    return browser, os_name, device


# --- where the visit came from ------------------------------------------------

# (name, host pattern). Matched against the referrer's host without "www.".
_KNOWN_SOURCES = [
    ("Google", r"(^|\.)google\.[a-z.]+$"),
    ("Bing", r"(^|\.)bing\.com$"),
    ("DuckDuckGo", r"(^|\.)duckduckgo\.com$"),
    ("Ecosia", r"(^|\.)ecosia\.org$"),
    ("Yahoo", r"(^|\.)yahoo\.[a-z.]+$"),
    ("Yandex", r"(^|\.)yandex\.[a-z.]+$"),
    ("Brave Search", r"^search\.brave\.com$"),
    ("ChatGPT", r"(^|\.)(chatgpt\.com|openai\.com)$"),
    ("Perplexity", r"(^|\.)perplexity\.ai$"),
    ("Claude", r"(^|\.)claude\.ai$"),
    ("Facebook", r"(^|\.)(facebook\.com|fb\.com|fb\.me)$"),
    ("Instagram", r"(^|\.)instagram\.com$"),
    ("X (Twitter)", r"^(t\.co|x\.com|twitter\.com)$"),
    ("LinkedIn", r"(^|\.)(linkedin\.com|lnkd\.in)$"),
    ("YouTube", r"(^|\.)(youtube\.com|youtu\.be)$"),
    ("Reddit", r"(^|\.)reddit\.com$"),
    ("TikTok", r"(^|\.)tiktok\.com$"),
    ("Threads", r"(^|\.)threads\.(net|com)$"),
    ("Bluesky", r"(^|\.)bsky\.app$"),
    ("Pinterest", r"(^|\.)pinterest\.[a-z.]+$"),
    ("Discord", r"(^|\.)discord(app)?\.com$"),
    ("SoundCloud", r"(^|\.)soundcloud\.com$"),
    ("Bandcamp", r"(^|\.)bandcamp\.com$"),
    ("Spotify", r"(^|\.)spotify\.com$"),
    ("Vimeo", r"(^|\.)vimeo\.com$"),
    ("Gmail", r"^mail\.google\.com$|com\.google\.android\.gm$"),
    ("Outlook", r"(^|\.)(outlook\.live\.com|outlook\.office\.com)$"),
]

# In-app browsers often send no referrer, but say who they are in the user agent.
_APP_SOURCES = [("Instagram", r"Instagram"), ("Facebook", r"FBAN|FBAV|FB_IAB"),
                ("TikTok", r"musical_ly|BytedanceWebview|TikTok"), ("LinkedIn", r"LinkedInApp"),
                ("Snapchat", r"Snapchat")]


# Short utm_source values people often use in their own links.
_UTM_ALIASES = {"ig": "Instagram", "fb": "Facebook", "yt": "YouTube", "li": "LinkedIn", "tw": "X (Twitter)",
                "x": "X (Twitter)", "tt": "TikTok", "sc": "SoundCloud", "newsletter": "Newsletter", "email": "Email"}


def _known(host: str) -> str | None:
    if host.startswith("mail.google."):
        return "Gmail"
    return next((n for n, rx in _KNOWN_SOURCES if re.search(rx, host)), None)


def clean_referrer(referrer: str | None, own_host: str) -> tuple[str | None, str | None]:
    """'https://www.google.se/search?q=…' → ('google.se', 'google.se/search'). Drops the query
    string (it can hold search terms or private data). Links within this site → (None, None)."""
    if not referrer:
        return None, None
    parts = urlsplit(referrer.strip())
    if parts.scheme == "android-app":  # Android apps: android-app://com.google.android.gm/
        host = parts.netloc.lower()
        return host, host
    if parts.scheme not in ("http", "https") or not parts.hostname:
        return None, None
    host = parts.hostname.lower().removeprefix("www.")
    if host == own_host.removeprefix("www."):
        return None, None
    return host, (host + parts.path.rstrip("/"))[:500]


def classify_source(ref_host: str | None, utm_source: str | None, ua: str) -> str:
    if utm_source:
        value = utm_source.strip().lower().removeprefix("www.")
        return (_UTM_ALIASES.get(value) or _known(value) or _known(value + ".com") or utm_source.strip())[:100]
    if ref_host:
        # m.facebook.com, l.instagram.com, lm.facebook.com … are the same site.
        return _known(ref_host) or _known(re.sub(r"^(m|l|lm|mobile)\.", "", ref_host)) or ref_host[:100]
    app = next((n for n, rx in _APP_SOURCES if re.search(rx, ua)), None)
    return app or "Direct / unknown"


# --- paths ------------------------------------------------------------------------

def clean_path(path: str) -> str:
    """No query strings, and no secret order tokens: /order/<token>/… → /order/…"""
    path = "/" + path.split("?", 1)[0].split("#", 1)[0].lstrip("/")
    path = re.sub(r"^/order/[^/]+", "/order/…", path)
    return path[:300]


# --- anonymous visitor id ---------------------------------------------------------

def _salt_for(db: Session, day: date) -> str:
    salt = db.get(AnalyticsSalt, day)
    if salt:
        return salt.salt
    # First event of a new day: new salt, forget the old ones, clean up old events.
    db.add(AnalyticsSalt(day=day, salt=secrets.token_hex(32)))
    try:
        db.commit()
    except IntegrityError:  # another request created it at the same moment
        db.rollback()
    db.execute(delete(AnalyticsSalt).where(AnalyticsSalt.day < day))
    cutoff = datetime.now(timezone.utc) - timedelta(days=RETENTION_DAYS)
    db.execute(delete(AnalyticsEvent).where(AnalyticsEvent.created_at < cutoff))
    db.commit()
    return db.get(AnalyticsSalt, day).salt


def visitor_id(db: Session, ip: str, ua: str) -> str:
    salt = _salt_for(db, datetime.now(timezone.utc).date())
    return hashlib.sha256(f"{salt}|{ip}|{ua}".encode()).hexdigest()[:32]


# --- ignored IPs ----------------------------------------------------------------------

def ip_network(ip: str) -> str:
    """The network to ignore for an address. IPv6 addresses change often (privacy extensions),
    so a whole /64, which is one home connection, is ignored; IPv4 just the address."""
    addr = ipaddress.ip_address(ip)
    prefix = 64 if addr.version == 6 else 32
    return str(ipaddress.ip_network(f"{addr}/{prefix}", strict=False))


def is_ignored(db: Session, ip: str | None) -> bool:
    if not ip:
        return False
    try:
        addr = ipaddress.ip_address(ip)
    except ValueError:
        return False
    for (net,) in db.execute(select(IgnoredIp.ip)):
        network = ipaddress.ip_network(net, strict=False)
        if addr.version == network.version and addr in network:
            return True
    return False
