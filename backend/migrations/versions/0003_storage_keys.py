"""Store storage keys ("private/<slug>/…") instead of absolute local file paths.

Revision ID: 0003
Revises: 0002
"""
import sqlalchemy as sa
from alembic import op

revision = "0003"
down_revision = "0002"
branch_labels = None
depends_on = None


def _to_key(path: str | None) -> str | None:
    # "/Users/…/backend/media/private/night-engine/stems/drums.wav" → "private/night-engine/stems/drums.wav"
    if not path or not path.startswith("/") or "/private/" not in path:
        return path
    return "private/" + path.split("/private/", 1)[1]


def upgrade() -> None:
    conn = op.get_bind()
    for table in ("track_versions", "stems"):
        rows = conn.execute(sa.text(f"SELECT id, file_path FROM {table} WHERE file_path IS NOT NULL")).fetchall()
        for row_id, path in rows:
            key = _to_key(path)
            if key != path:
                conn.execute(sa.text(f"UPDATE {table} SET file_path = :k WHERE id = :i"), {"k": key, "i": row_id})


def downgrade() -> None:
    pass  # keys still work with local storage; nothing to undo
