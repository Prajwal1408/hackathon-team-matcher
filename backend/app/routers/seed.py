from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import Event, Profile
from ..seed import seed_data

router = APIRouter(tags=["development"])


@router.post("/seed")
def load_sample_data(db: Session = Depends(get_db)):
    event_count_before = db.scalar(select(func.count()).select_from(Event))
    profile_count_before = db.scalar(select(func.count()).select_from(Profile))
    seed_data(db)
    event_count_after = db.scalar(select(func.count()).select_from(Event))
    profile_count_after = db.scalar(select(func.count()).select_from(Profile))
    events_added = event_count_after - event_count_before
    profiles_added = profile_count_after - profile_count_before
    return {
        "events_added": events_added,
        "profiles_added": profiles_added,
        "message": "Sample data loaded" if events_added else "Existing event data was left unchanged",
    }
