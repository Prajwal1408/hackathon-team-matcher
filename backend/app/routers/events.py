import json
from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException, Response, status
from pydantic import TypeAdapter, ValidationError
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from ..constants import SUPPORTED_PLATFORMS
from ..database import get_db
from ..models import Event, Profile, TeamRequest
from ..schemas import (
    EventCreate,
    EventPreset,
    EventRead,
    EventUpdate,
    EventsImportRequest,
    EventsImportResponse,
)

router = APIRouter(prefix="/events", tags=["events"])
PRESETS_PATH = Path(__file__).resolve().parents[2] / "data" / "hackathons.json"


@router.get("/platforms", response_model=list[str])
def list_platforms():
    return SUPPORTED_PLATFORMS


@router.get("/presets", response_model=list[EventPreset])
def list_event_presets():
    try:
        contents = json.loads(PRESETS_PATH.read_text(encoding="utf-8"))
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail="Hackathon preset file was not found") from exc
    except (OSError, UnicodeDecodeError) as exc:
        raise HTTPException(status_code=500, detail="Hackathon preset file could not be read") from exc
    except json.JSONDecodeError as exc:
        raise HTTPException(status_code=500, detail="Hackathon preset file contains invalid JSON") from exc

    try:
        return TypeAdapter(list[EventPreset]).validate_python(contents)
    except ValidationError as exc:
        raise HTTPException(status_code=500, detail="Hackathon preset file contains invalid event data") from exc


@router.post("/import", response_model=EventsImportResponse)
def import_events(payload: EventsImportRequest, db: Session = Depends(get_db)):
    existing_events = list(db.scalars(select(Event)))
    name_platform_keys = {
        (event.name.casefold(), event.platform.casefold()) for event in existing_events
    }
    external_urls = {
        event.external_url.casefold()
        for event in existing_events
        if event.external_url is not None
    }

    imported_events = []
    skipped = 0
    for preset in payload.events:
        event_data = preset.model_dump()
        key = (event_data["name"].casefold(), event_data["platform"].casefold())
        external_url = event_data["external_url"]
        url_key = external_url.casefold() if external_url else None
        if key in name_platform_keys or (url_key and url_key in external_urls):
            skipped += 1
            continue

        event = Event(**event_data, source_type="imported")
        db.add(event)
        db.flush()
        imported_events.append(EventRead.model_validate(event))
        name_platform_keys.add(key)
        if url_key:
            external_urls.add(url_key)

    db.commit()
    return EventsImportResponse(
        imported=len(imported_events),
        skipped=skipped,
        items=imported_events,
    )


@router.post("", response_model=EventRead, status_code=status.HTTP_201_CREATED)
def create_event(payload: EventCreate, db: Session = Depends(get_db)):
    event = Event(**payload.model_dump(exclude={"source_type"}), source_type="manual")
    db.add(event)
    db.commit()
    db.refresh(event)
    return event


@router.get("", response_model=list[EventRead])
def list_events(db: Session = Depends(get_db)):
    return list(db.scalars(select(Event).order_by(Event.id)))


@router.patch("/{event_id}", response_model=EventRead)
def update_event(event_id: int, payload: EventUpdate, db: Session = Depends(get_db)):
    event = db.get(Event, event_id)
    if event is None:
        raise HTTPException(status_code=404, detail="Event not found")
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(event, field, value)
    db.commit()
    db.refresh(event)
    return event


@router.delete("/{event_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_event(event_id: int, db: Session = Depends(get_db)):
    event = db.get(Event, event_id)
    if event is None:
        raise HTTPException(status_code=404, detail="Event not found")
    profile_ids = select(Profile.id).where(Profile.event_id == event_id)
    db.execute(delete(TeamRequest).where(TeamRequest.event_id == event_id))
    db.execute(
        delete(TeamRequest).where(
            (TeamRequest.from_profile_id.in_(profile_ids))
            | (TeamRequest.to_profile_id.in_(profile_ids))
        )
    )
    db.execute(delete(Profile).where(Profile.event_id == event_id))
    db.delete(event)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
