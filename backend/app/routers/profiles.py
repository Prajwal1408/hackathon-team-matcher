from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy import delete, or_, select
from sqlalchemy.orm import Session

from ..database import get_db
from ..constants import SKILL_SUGGESTIONS, SUPPORTED_ROLES, SUPPORTED_TIMEZONES
from ..models import Event, Profile, TeamRequest
from ..schemas import ProfileCreate, ProfileOptionsRead, ProfileRead, ProfileUpdate

router = APIRouter(prefix="/profiles", tags=["profiles"])


@router.get("/options", response_model=ProfileOptionsRead)
def get_profile_options():
    return ProfileOptionsRead(
        roles=SUPPORTED_ROLES,
        timezones=SUPPORTED_TIMEZONES,
        skill_suggestions=SKILL_SUGGESTIONS,
    )


def profile_to_read(profile: Profile) -> ProfileRead:
    return ProfileRead(
        id=profile.id,
        event_id=profile.event_id,
        display_name=profile.display_name,
        role_desired=profile.role_desired,
        skills=profile.skills_json,
        timezone=profile.timezone,
        availability_hours=profile.availability_hours,
    )


@router.post("", response_model=ProfileRead, status_code=201)
def create_profile(payload: ProfileCreate, db: Session = Depends(get_db)):
    if db.get(Event, payload.event_id) is None:
        raise HTTPException(status_code=404, detail="Event not found")
    profile = Profile(
        event_id=payload.event_id,
        display_name=payload.display_name,
        role_desired=payload.role_desired,
        skills_json=payload.skills,
        timezone=payload.timezone,
        availability_hours=payload.availability_hours,
    )
    db.add(profile)
    db.commit()
    db.refresh(profile)
    return profile_to_read(profile)


@router.patch("/{profile_id}", response_model=ProfileRead)
def update_profile(
    profile_id: int,
    payload: ProfileUpdate,
    db: Session = Depends(get_db),
):
    profile = db.get(Profile, profile_id)
    if profile is None:
        raise HTTPException(status_code=404, detail="Profile not found")
    changes = payload.model_dump(exclude_unset=True)
    if "event_id" in changes and db.get(Event, changes["event_id"]) is None:
        raise HTTPException(status_code=404, detail="Event not found")
    if "event_id" in changes and changes["event_id"] != profile.event_id:
        db.execute(
            delete(TeamRequest).where(
                or_(
                    TeamRequest.from_profile_id == profile_id,
                    TeamRequest.to_profile_id == profile_id,
                )
            )
        )
    if "skills" in changes:
        changes["skills_json"] = changes.pop("skills")
    for field, value in changes.items():
        setattr(profile, field, value)
    db.commit()
    db.refresh(profile)
    return profile_to_read(profile)


@router.delete("/{profile_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_profile(profile_id: int, db: Session = Depends(get_db)):
    profile = db.get(Profile, profile_id)
    if profile is None:
        raise HTTPException(status_code=404, detail="Profile not found")
    db.execute(
        delete(TeamRequest).where(
            or_(
                TeamRequest.from_profile_id == profile_id,
                TeamRequest.to_profile_id == profile_id,
            )
        )
    )
    db.delete(profile)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("", response_model=list[ProfileRead])
def list_profiles(
    event_id: int | None = Query(default=None),
    db: Session = Depends(get_db),
):
    query = select(Profile).order_by(Profile.id)
    if event_id is not None:
        query = query.where(Profile.event_id == event_id)
    return [profile_to_read(profile) for profile in db.scalars(query)]
