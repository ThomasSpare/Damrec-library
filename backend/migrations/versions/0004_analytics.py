"""Analytics: events (page views and plays), daily salts, ignored IPs.

Revision ID: 0004
Revises: 0003
"""
import sqlalchemy as sa
from alembic import op

revision = "0004"
down_revision = "0003"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "analytics_events",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("kind", sa.String(20), nullable=False),
        sa.Column("visitor", sa.String(32), nullable=False),
        sa.Column("path", sa.String(300), nullable=False),
        sa.Column("entry", sa.Boolean(), nullable=False),
        sa.Column("track", sa.String(120)),
        sa.Column("track_title", sa.String(200)),
        sa.Column("version", sa.String(20)),
        sa.Column("source", sa.String(100)),
        sa.Column("referrer", sa.String(500)),
        sa.Column("utm_source", sa.String(100)),
        sa.Column("utm_medium", sa.String(100)),
        sa.Column("utm_campaign", sa.String(100)),
        sa.Column("country", sa.String(2)),
        sa.Column("region", sa.String(100)),
        sa.Column("city", sa.String(100)),
        sa.Column("browser", sa.String(40)),
        sa.Column("os", sa.String(40)),
        sa.Column("device", sa.String(20)),
        sa.Column("language", sa.String(20)),
        sa.Column("screen_width", sa.Integer()),
    )
    op.create_index("ix_analytics_events_created_at", "analytics_events", ["created_at"])
    op.create_index("ix_analytics_events_visitor", "analytics_events", ["visitor"])
    op.create_table(
        "analytics_salts",
        sa.Column("day", sa.Date(), primary_key=True),
        sa.Column("salt", sa.String(64), nullable=False),
    )
    op.create_table(
        "analytics_ignored_ips",
        sa.Column("ip", sa.String(64), primary_key=True),
        sa.Column("label", sa.String(100), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )


def downgrade() -> None:
    op.drop_table("analytics_ignored_ips")
    op.drop_table("analytics_salts")
    op.drop_index("ix_analytics_events_visitor", "analytics_events")
    op.drop_index("ix_analytics_events_created_at", "analytics_events")
    op.drop_table("analytics_events")
