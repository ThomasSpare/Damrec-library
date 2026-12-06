"""Download DB-IP's free "IP to City Lite" database (CC BY 4.0, updated monthly).

    python scripts/fetch_geoip.py [destination]   (default: geoip/dbip-city-lite.mmdb)

Run by the Dockerfile; run it once locally too if you want locations in development.
Never fails the build: without the file, analytics simply has no locations.
"""
import gzip
import shutil
import sys
import urllib.request
from datetime import date
from pathlib import Path

dest = Path(sys.argv[1] if len(sys.argv) > 1 else Path(__file__).resolve().parent.parent / "geoip" / "dbip-city-lite.mmdb")
dest.parent.mkdir(parents=True, exist_ok=True)

today = date.today()
last_month = date(today.year - (today.month == 1), (today.month - 2) % 12 + 1, 1)
for month in (today, last_month):  # this month's file may not be published yet on the 1st
    url = f"https://download.db-ip.com/free/dbip-city-lite-{month:%Y-%m}.mmdb.gz"
    try:
        tmp = dest.with_suffix(".tmp")
        # The download site rejects Python's default User-Agent.
        request = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (compatible; geoip-fetch)"})
        with urllib.request.urlopen(request, timeout=120) as response, gzip.open(response) as gz, tmp.open("wb") as out:
            shutil.copyfileobj(gz, out)
        tmp.replace(dest)
        print(f"GeoIP: saved {url} → {dest}")
        break
    except Exception as exc:  # noqa: BLE001
        print(f"GeoIP: could not download {url}: {exc}")
else:
    print("GeoIP: no database; analytics will run without visitor locations")
