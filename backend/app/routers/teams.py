from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..constants import SUPPORTED_ROLES, normalize_role, normalize_skill
from ..database import get_db
from ..models import Event, Profile
from ..schemas import ProfileRead, TeamSummaryRead
from ..services.teams import accepted_team_for_profile
from .profiles import profile_to_read

router = APIRouter(prefix="/teams", tags=["teams"])


@router.get("/{profile_id}", response_model=TeamSummaryRead)
def get_team(profile_id: int, db: Session = Depends(get_db)):
    profile = db.get(Profile, profile_id)
    if profile is None:
        raise HTTPException(status_code=404, detail="Profile not found")
    event = db.get(Event, profile.event_id)
    if event is None:
        raise HTTPException(status_code=404, detail="Event not found")

    team_ids = accepted_team_for_profile(db, profile.event_id, profile.id)
    profiles = list(
        db.scalars(
            select(Profile).where(Profile.event_id == profile.event_id).order_by(Profile.id)
        )
    )
    team_profiles = [member for member in profiles if member.id in team_ids]
    available_candidates = [member for member in profiles if member.id not in team_ids]
    represented_roles = {normalize_role(member.role_desired) for member in team_profiles}
    candidate_roles = {normalize_role(member.role_desired) for member in available_candidates}
    missing_roles = [
        role for role in SUPPORTED_ROLES
        if role in candidate_roles and role not in represented_roles
    ]
    represented_skills = {
        normalize_skill(skill)
        for member in team_profiles
        for skill in member.skills_json or []
    }
    available_skills = {
        normalize_skill(skill)
        for member in available_candidates
        for skill in member.skills_json or []
    }
    missing_skills = sorted(available_skills - represented_skills)
    team_size = len(team_profiles)

    return TeamSummaryRead(
        profile_id=profile.id,
        event_id=profile.event_id,
        team_members=[profile_to_read(member) for member in team_profiles],
        accepted_teammates=[
            profile_to_read(member) for member in team_profiles if member.id != profile.id
        ],
        team_size=team_size,
        max_team_size=event.max_team_size,
        open_seats=max(0, event.max_team_size - team_size),
        missing_roles=missing_roles,
        missing_skills=missing_skills,
    )
