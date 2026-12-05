"""Licences: Extended price per track, licence tier + code per order item, terms acceptance.

Revision ID: 0002
Revises: 0001
"""
import secrets

import sqlalchemy as sa
from alembic import op

revision = "0002"
down_revision = "0001"
branch_labels = None
depends_on = None

_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"


def upgrade() -> None:
    # 1. Add the columns (with defaults so existing rows are valid).
    with op.batch_alter_table("tracks") as batch:
        batch.add_column(sa.Column("extended_price_sek", sa.Integer(), nullable=False, server_default="0"))
    with op.batch_alter_table("orders") as batch:
        batch.add_column(sa.Column("customer_name", sa.String(200), nullable=True))
        batch.add_column(sa.Column("terms_version", sa.String(20), nullable=False, server_default="1"))
        batch.add_column(sa.Column("accepted_terms_at", sa.DateTime(timezone=True), nullable=True))
        batch.add_column(sa.Column("withdrawal_waived", sa.Boolean(), nullable=False, server_default=sa.false()))
    with op.batch_alter_table("order_items") as batch:
        batch.add_column(sa.Column("licence", sa.String(20), nullable=False, server_default="standard"))
        batch.add_column(sa.Column("licence_code", sa.String(20), nullable=True))

    # 2. Fill in data for existing rows.
    conn = op.get_bind()
    conn.execute(sa.text("UPDATE tracks SET extended_price_sek = price_sek * 3"))
    conn.execute(sa.text("UPDATE orders SET accepted_terms_at = created_at"))
    for (item_id,) in conn.execute(sa.text("SELECT id FROM order_items")).fetchall():
        code = "DMR-" + "".join(secrets.choice(_ALPHABET) for _ in range(8))
        conn.execute(sa.text("UPDATE order_items SET licence_code = :c WHERE id = :i"), {"c": code, "i": item_id})

    # 3. Now that every row has a code, make it required and unique.
    with op.batch_alter_table("order_items") as batch:
        batch.alter_column("licence_code", existing_type=sa.String(20), nullable=False)
        batch.create_unique_constraint("uq_order_items_licence_code", ["licence_code"])
    with op.batch_alter_table("orders") as batch:
        batch.alter_column("accepted_terms_at", existing_type=sa.DateTime(timezone=True), nullable=False)


def downgrade() -> None:
    with op.batch_alter_table("order_items") as batch:
        batch.drop_constraint("uq_order_items_licence_code", type_="unique")
        batch.drop_column("licence_code")
        batch.drop_column("licence")
    with op.batch_alter_table("orders") as batch:
        batch.drop_column("withdrawal_waived")
        batch.drop_column("accepted_terms_at")
        batch.drop_column("terms_version")
        batch.drop_column("customer_name")
    with op.batch_alter_table("tracks") as batch:
        batch.drop_column("extended_price_sek")
