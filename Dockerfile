# One image for the whole site: Angular is built in stage 1, then served by FastAPI.

# --- 1. Build the Angular app -------------------------------------------------
FROM node:24-slim AS frontend
WORKDIR /web
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY frontend/ ./
RUN npx ng build --configuration production

# --- 2. Python backend (+ ffmpeg for MP3 previews) ----------------------------
FROM python:3.11-slim
RUN apt-get update \
    && apt-get install -y --no-install-recommends ffmpeg \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY backend/requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt
# GeoIP database for analytics (visitor country/city). Its own layer, so it isn't
# re-downloaded on every code change; it refreshes when Railway rebuilds without cache.
COPY backend/scripts/fetch_geoip.py ./scripts/
RUN python scripts/fetch_geoip.py /app/geoip/dbip-city-lite.mmdb
COPY backend/ ./
COPY --from=frontend /web/dist/frontend/browser ./static

ENV STATIC_DIR=/app/static \
    PYTHONUNBUFFERED=1

# Railway sets $PORT. --proxy-headers: trust Railway's proxy about https/client IP.
CMD ["sh", "-c", "uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000} --proxy-headers --forwarded-allow-ips='*'"]
