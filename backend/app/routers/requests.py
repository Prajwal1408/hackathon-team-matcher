from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy import delete, or_, select, text
from sqlalchemy.orm import Session, aliased

from ..database import get_db
from ..models import Event, Profile, TeamRequest
from ..schemas import (
    TeamRequestCreate,
    TeamRequestNoteUpdate,
    TeamRequestRead,
    TeamRequestStatusUpdate,
)

router = APIRouter(prefix="/team-requests", tags=["team requests"])


def request_to_read(request: TeamRequest, sender: Profile, recipient: Profile) -> TeamRequestRead:
    return TeamRequestRead(
        id=request.id,
        event_id=request.event_id,
        from_profile_id=request.from_profile_id,
        to_profile_id=request.to_profile_id,
        status=request.status,
        note=request.note,
        created_at=request.created_at,
        from_name=sender.display_name,
        to_name=recipient.display_name,
    )


@router.post("", response_model=TeamRequestRead, status_code=201)
def create_team_request(payload: TeamRequestCreate, db: Session = Depends(get_db)):
    sender = db.get(Profile, payload.from_profile_id)
    recipient = db.get(Profile, payload.to_profile_id)
    if sender is None or recipient is None:
        raise HTTPException(status_code=404, detail="Profile not found")
    if sender.id == recipient.id:
        raise HTTPException(status_code=400, detail="A profile cannot invite itself")
    if sender.event_id != payload.event_id or recipient.event_id != payload.event_id:
        raise HTTPException(status_code=400, detail="Both profiles must belong to the selected event")

    existing = db.scalar(
        select(TeamRequest).where(
            TeamRequest.event_id == payload.event_id,
            TeamRequest.status == "pending",
            or_(
                (TeamRequest.from_profile_id == sender.id)
                & (TeamRequest.to_profile_id == recipient.id),
                (TeamRequest.from_profile_id == recipient.id)
                & (TeamRequest.to_profile_id == sender.id),
            ),
        )
    )
    if existing is not None:
        raise HTTPException(status_code=409, detail="A pending request already exists between these profiles")

    request = TeamRequest(
        event_id=payload.event_id,
        from_profile_id=sender.id,
        to_profile_id=recipient.id,
        note=payload.note.strip(),
    )
    db.add(request)
    db.commit()
    db.refresh(request)
    return request_to_read(request, sender, recipient)


@router.get("", response_model=list[TeamRequestRead])
def list_team_requests(
    event_id: int = Query(...),
    profile_id: int = Query(...),
    db: Session = Depends(get_db),
):
    sender = aliased(Profile)
    recipient = aliased(Profile)
    rows = db.execute(
        select(TeamRequest, sender, recipient)
        .join(sender, TeamRequest.from_profile_id == sender.id)
        .join(recipient, TeamRequest.to_profile_id == recipient.id)
        .where(
            TeamRequest.event_id == event_id,
            or_(
                TeamRequest.from_profile_id == profile_id,
                TeamRequest.to_profile_id == profile_id,
            ),
        )
        .order_by(TeamRequest.created_at.desc(), TeamRequest.id.desc())
    ).all()
    return [request_to_read(request, from_profile, to_profile) for request, from_profile, to_profile in rows]


@router.patch("/{request_id}", response_model=TeamRequestRead)
def update_team_request(
    request_id: int,
    payload: TeamRequestStatusUpdate,
    db: Session = Depends(get_db),
):
    db.connection().exec_driver_sql("BEGIN IMMEDIATE")
    request = db.get(TeamRequest, request_id)
    if request is None:
        db.rollback()
        raise HTTPException(status_code=404, detail="Team request not found")
    if request.status != "pending":
        db.rollback()
        raise HTTPException(status_code=400, detail="Only pending requests can be updated")
    if payload.status == "accepted":
        event = db.get(Event, request.event_id)
        if event is None:
            db.rollback()
            raise HTTPException(status_code=404, detail="Event not found")
        team_size = db.scalar(
            text(
                """
                WITH RECURSIVE team_profiles(profile_id) AS (
                    SELECT :from_profile_id
                    UNION
                    SELECT :to_profile_id
                    UNION
                    SELECT CASE
                        WHEN accepted.from_profile_id = team_profiles.profile_id
                        THEN accepted.to_profile_id
                        ELSE accepted.from_profile_id
                    END
                    FROM team_requests AS accepted
                    JOIN team_profiles
                      ON accepted.from_profile_id = team_profiles.profile_id
                      OR accepted.to_profile_id = team_profiles.profile_id
                    WHERE accepted.event_id = :event_id
                      AND accepted.status = 'accepted'
                )
                SELECT COUNT(*) FROM team_profiles
                """
            ),
            {
                "from_profile_id": request.from_profile_id,
                "to_profile_id": request.to_profile_id,
                "event_id": request.event_id,
            },
        )
        if team_size > event.max_team_size:
            db.rollback()
            raise HTTPException(
                status_code=409,
                detail=(
                    f"Team size limit reached (max {event.max_team_size} members); "
                    "cannot accept more members."
                ),
            )
    request.status = payload.status
    db.commit()
    db.refresh(request)
    sender = db.get(Profile, request.from_profile_id)
    recipient = db.get(Profile, request.to_profile_id)
    return request_to_read(request, sender, recipient)


@router.patch("/{request_id}/note", response_model=TeamRequestRead)
def update_team_request_note(
    request_id: int,
    payload: TeamRequestNoteUpdate,
    db: Session = Depends(get_db),
):
    request = db.get(TeamRequest, request_id)
    if request is None:
        raise HTTPException(status_code=404, detail="Team request not found")
    if request.status != "pending":
        raise HTTPException(status_code=400, detail="Only pending request notes can be edited")
    request.note = payload.note.strip()
    db.commit()
    db.refresh(request)
    sender = db.get(Profile, request.from_profile_id)
    recipient = db.get(Profile, request.to_profile_id)
    return request_to_read(request, sender, recipient)


@router.delete("/{request_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_team_request(request_id: int, db: Session = Depends(get_db)):
    request = db.get(TeamRequest, request_id)
    if request is None:
        raise HTTPException(status_code=404, detail="Team request not found")
    db.execute(delete(TeamRequest).where(TeamRequest.id == request_id))
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
