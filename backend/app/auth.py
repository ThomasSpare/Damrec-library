"""Admin authentication: a single shared secret, sent as the X-Admin-Token header.

Simple on purpose: there is one admin (you). Set ADMIN_TOKEN to a long random string;
if it isn't set, the admin API is switched off entirely.
"""
import os
import secrets

from fastapi import Header, HTTPException


def require_admin(x_admin_token: str | None = Header(default=None)) -> None:
    expected = os.getenv("ADMIN_TOKEN")
    if not expected:
        raise HTTPException(503, "Admin is disabled. Start the backend with ADMIN_TOKEN set.")
    # compare_digest takes the same time whether the first or last character differs,
    # so the token can't be guessed by timing responses.
    if not x_admin_token or not secrets.compare_digest(x_admin_token, expected):
        raise HTTPException(401, "Invalid admin token")
