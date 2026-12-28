from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import Profile
from ..schemas import MatchRead
from ..services.matcher import rank_candidates
from ..services.teams import accepted_team_for_profile
from .profiles import profile_to_read

router = APIRouter(tags=["matching"])


@router.get("/matches/{profile_id}", response_model=list[MatchRead])
def get_matches(profile_id: int, db: Session = Depends(get_db)):
    requester = db.get(Profile, profile_id)
    if requester is None:
        raise HTTPException(status_code=404, detail="Profile not found")
    profiles = list(
        db.scalars(select(Profile).where(Profile.event_id == requester.event_id))
    )
    accepted_team_ids = accepted_team_for_profile(
        db, requester.event_id, requester.id
    )
    results = []
    for result in rank_candidates(requester, profiles):
        match = profile_to_read(result["profile"]).model_dump()
        match.update(
            {
                key: result[key]
                for key in (
                    "score",
                    "role_score",
                    "skill_score",
                    "availability_score",
                    "overlapping_skills",
                    "missing_skills_filled",
                    "complementary_role",
                    "reason",
                )
            }
        )
        match["already_teammate"] = result["profile"].id in accepted_team_ids
        results.append(match)
    return results
