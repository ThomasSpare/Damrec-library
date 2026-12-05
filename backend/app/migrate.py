"""Database migrations (Alembic), run automatically on startup.

Changing a model? Create a migration, check it, and restart:
    .venv/bin/alembic revision --autogenerate -m "what changed"
"""
from pathlib import Path

from alembic import command
from alembic.config import Config
from sqlalchemy import inspect

from .db import engine

BACKEND_DIR = Path(__file__).resolve().parent.parent
BASELINE = "0001"


def run_migrations() -> None:
    cfg = Config(str(BACKEND_DIR / "alembic.ini"))
    cfg.set_main_option("script_location", str(BACKEND_DIR / "migrations"))

    tables = inspect(engine).get_table_names()
    if "tracks" in tables and "alembic_version" not in tables:
        # Created by create_all() before migrations existed: it matches the baseline.
        command.stamp(cfg, BASELINE)
    command.upgrade(cfg, "head")
