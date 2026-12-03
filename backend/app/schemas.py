"""API response shapes. JSON keys are camelCase so they match the Angular TypeScript models."""
from pydantic import BaseModel, ConfigDict, field_validator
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
    stems_price_sek: int
    versions: list[TrackVersionOut]
    stems: list[StemOut]

    @field_validator("moods", mode="before")
    @classmethod
    def mood_names(cls, value):
        """The DB gives Mood objects; the API sends plain names: ["Dark", "Ambient"]."""
        return [m if isinstance(m, str) else m.name for m in value]
