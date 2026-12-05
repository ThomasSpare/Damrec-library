"""API response shapes. JSON keys are camelCase so they match the Angular TypeScript models."""
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, EmailStr, field_validator
from pydantic.alias_generators import to_camel


class ApiModel(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True, from_attributes=True)


class TrackVersionOut(ApiModel):
    id: int
    label: str
    duration_sec: int
    preview_url: str


class StemOut(ApiModel):
    id: int
    name: str


class TrackOut(ApiModel):
    id: int
    slug: str
    title: str
    bpm: int
    key: str
    moods: list[str]
    description: str
    cover: str
    price_sek: int
    extended_price_sek: int
    stems_price_sek: int
    versions: list[TrackVersionOut]
    stems: list[StemOut]
    purchasable: bool

    @field_validator("moods", mode="before")
    @classmethod
    def mood_names(cls, value):
        """The DB gives Mood objects; the API sends plain names: ["Dark", "Ambient"]."""
        return [m if isinstance(m, str) else m.name for m in value]


# --- shop ---------------------------------------------------------------

class CartItemIn(ApiModel):
    track_id: int
    stems: bool = False
    licence: Literal["standard", "extended"] = "standard"


class CheckoutIn(ApiModel):
    items: list[CartItemIn]
    terms_version: str  # the version the buyer was shown
    accept_terms: bool
    waive_withdrawal: bool


class CheckoutOut(ApiModel):
    url: str


class DownloadOut(ApiModel):
    label: str  # "Full", "60s", "Drums", "Everything (zip)"
    kind: str  # version | stem | zip
    url: str  # signed, expires after a while — the order page fetches fresh ones


class OrderItemOut(ApiModel):
    title: str
    slug: str
    cover: str
    licence: str
    licence_name: str
    licence_code: str
    include_stems: bool
    price_sek: int
    downloads: list[DownloadOut]  # empty until the order is paid


class OrderOut(ApiModel):
    token: str
    status: str
    email: str | None
    customer_name: str | None
    total_sek: int
    terms_version: str
    paid_at: datetime | None
    items: list[OrderItemOut]


class ResendLinksIn(ApiModel):
    email: EmailStr


class LicenceOut(ApiModel):
    id: str
    name: str
    summary: list[str]


class LicencesOut(ApiModel):
    terms_version: str
    licences: list[LicenceOut]


class TermsOut(ApiModel):
    version: str
    text: str
