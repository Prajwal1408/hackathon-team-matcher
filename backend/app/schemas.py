from datetime import date, datetime
from typing import Annotated, Literal
from urllib.parse import urlsplit

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from .constants import normalize_role, normalize_skill, normalize_timezone


class EventFields(BaseModel):
    name: Annotated[str, Field(min_length=1, max_length=160)]
    platform: Annotated[str, Field(min_length=1, max_length=80)]
    start_date: Annotated[str, Field(min_length=10, max_length=10)]
    deadline: Annotated[str, Field(min_length=10, max_length=10)]
    max_team_size: Annotated[int, Field(ge=2, le=100)]
    notes: Annotated[str | None, Field(max_length=1000)] = None
    external_url: Annotated[str | None, Field(max_length=2000)] = None
    source_label: Annotated[str | None, Field(max_length=200)] = None

    @field_validator("name", "platform")
    @classmethod
    def strip_required_text(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("This field cannot be blank")
        return cleaned

    @field_validator("start_date", "deadline")
    @classmethod
    def validate_iso_date(cls, value: str | None) -> str | None:
        if value is None:
            return None
        try:
            date.fromisoformat(value)
        except ValueError as exc:
            raise ValueError("Date must use ISO format YYYY-MM-DD") from exc
        return value

    @model_validator(mode="after")
    def validate_deadline_order(self):
        if self.start_date and self.deadline and date.fromisoformat(self.deadline) < date.fromisoformat(self.start_date):
            raise ValueError("Registration deadline cannot be earlier than the event start date")
        return self

    @field_validator("notes")
    @classmethod
    def normalize_notes(cls, value: str | None) -> str | None:
        return value.strip() if value is not None else None

    @field_validator("external_url")
    @classmethod
    def validate_external_url(cls, value: str | None) -> str | None:
        if value is None or not value.strip():
            return None
        url = value.strip()
        parsed = urlsplit(url)
        if parsed.scheme not in {"http", "https"} or not parsed.netloc:
            raise ValueError("External URL must be an absolute http or https URL")
        return url

    @field_validator("source_label")
    @classmethod
    def normalize_source_label(cls, value: str | None) -> str | None:
        return value.strip() or None if value is not None else None


class EventCreate(EventFields):
    source_type: Literal["manual", "imported"] = "manual"


class EventUpdate(EventFields):
    name: Annotated[str | None, Field(min_length=1, max_length=160)] = None
    platform: Annotated[str | None, Field(min_length=1, max_length=80)] = None
    start_date: Annotated[str | None, Field(min_length=10, max_length=10)] = None
    deadline: Annotated[str | None, Field(min_length=10, max_length=10)] = None
    max_team_size: Annotated[int | None, Field(ge=2, le=100)] = None
    source_type: Literal["manual", "imported"] | None = None

    @model_validator(mode="after")
    def validate_patch(self):
        if not self.model_fields_set:
            raise ValueError("At least one field must be provided")
        for field in ("name", "platform", "start_date", "deadline", "max_team_size", "source_type"):
            if field in self.model_fields_set and getattr(self, field) is None:
                raise ValueError(f"{field} cannot be null")
        if (
            self.start_date
            and self.deadline
            and date.fromisoformat(self.deadline) < date.fromisoformat(self.start_date)
        ):
            raise ValueError("Registration deadline cannot be earlier than the event start date")
        return self


class EventRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    platform: str
    start_date: str
    deadline: str
    max_team_size: int
    notes: str | None = None
    external_url: str | None = None
    source_type: Literal["manual", "imported"]
    source_label: str | None = None


class EventPreset(EventFields):
    pass


class EventsImportRequest(BaseModel):
    events: list[EventPreset] = Field(default_factory=list, max_length=100)


class EventsImportResponse(BaseModel):
    imported: int
    skipped: int
    items: list[EventRead]


class ProfileCreate(BaseModel):
    event_id: int
    display_name: Annotated[str, Field(min_length=1, max_length=100)]
    role_desired: Annotated[str, Field(min_length=1, max_length=80)]
    skills: list[str] = Field(default_factory=list)
    timezone: Annotated[str, Field(min_length=1, max_length=80)]
    availability_hours: Annotated[int, Field(ge=1, le=168)]

    @field_validator("display_name", "role_desired", "timezone")
    @classmethod
    def strip_required_text(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("This field cannot be blank")
        return cleaned

    @field_validator("role_desired")
    @classmethod
    def canonicalize_role(cls, value: str) -> str:
        return normalize_role(value)

    @field_validator("timezone")
    @classmethod
    def canonicalize_timezone(cls, value: str) -> str:
        return normalize_timezone(value)

    @field_validator("skills")
    @classmethod
    def normalize_skills(cls, values: list[str]) -> list[str]:
        return list(dict.fromkeys(normalize_skill(skill) for skill in values if skill.strip()))


class ProfileUpdate(BaseModel):
    event_id: int | None = None
    display_name: Annotated[str | None, Field(min_length=1, max_length=100)] = None
    role_desired: Annotated[str | None, Field(min_length=1, max_length=80)] = None
    skills: list[str] | None = None
    timezone: Annotated[str | None, Field(min_length=1, max_length=80)] = None
    availability_hours: Annotated[int | None, Field(ge=1, le=168)] = None

    @field_validator("display_name", "role_desired", "timezone")
    @classmethod
    def strip_optional_text(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("This field cannot be blank")
        return cleaned

    @field_validator("role_desired")
    @classmethod
    def canonicalize_role(cls, value: str | None) -> str | None:
        return normalize_role(value) if value is not None else None

    @field_validator("timezone")
    @classmethod
    def canonicalize_timezone(cls, value: str | None) -> str | None:
        return normalize_timezone(value) if value is not None else None

    @field_validator("skills")
    @classmethod
    def normalize_optional_skills(cls, values: list[str] | None) -> list[str] | None:
        if values is None:
            return None
        return list(dict.fromkeys(normalize_skill(skill) for skill in values if skill.strip()))

    @model_validator(mode="after")
    def validate_patch(self):
        if not self.model_fields_set:
            raise ValueError("At least one field must be provided")
        if any(getattr(self, field) is None for field in self.model_fields_set):
            raise ValueError("Profile fields cannot be null")
        return self


class ProfileRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    event_id: int
    display_name: str
    role_desired: str
    skills: list[str]
    timezone: str
    availability_hours: int


class MatchRead(ProfileRead):
    score: Annotated[int, Field(ge=0, le=100)]
    role_score: Annotated[int, Field(ge=0, le=40)]
    skill_score: Annotated[int, Field(ge=0, le=40)]
    availability_score: Annotated[int, Field(ge=0, le=20)]
    overlapping_skills: list[str]
    missing_skills_filled: list[str]
    complementary_role: bool
    reason: str
    already_teammate: bool = False


class ProfileOptionsRead(BaseModel):
    roles: list[str]
    timezones: list[str]
    skill_suggestions: list[str]


class TeamSummaryRead(BaseModel):
    profile_id: int
    event_id: int
    team_members: list[ProfileRead]
    accepted_teammates: list[ProfileRead]
    team_size: int
    max_team_size: int
    open_seats: int
    missing_roles: list[str]
    missing_skills: list[str]


class TeamRequestCreate(BaseModel):
    event_id: int
    from_profile_id: int
    to_profile_id: int
    note: Annotated[str, Field(default="", max_length=500)]


class TeamRequestStatusUpdate(BaseModel):
    status: Literal["accepted", "declined"]


class TeamRequestNoteUpdate(BaseModel):
    note: Annotated[str, Field(max_length=500)]


class TeamRequestRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    event_id: int
    from_profile_id: int
    to_profile_id: int
    status: str
    note: str
    created_at: datetime
    from_name: str
    to_name: str
