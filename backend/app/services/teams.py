from sqlalchemy import select
from sqlalchemy.orm import Session

from ..models import Profile, TeamRequest


def serialize_sqlite_write(db: Session) -> None:
    if db.get_bind().dialect.name == "sqlite":
        db.connection().exec_driver_sql("BEGIN IMMEDIATE")


def accepted_team_components(db: Session, event_id: int) -> list[set[int]]:
    profile_ids = set(
        db.scalars(select(Profile.id).where(Profile.event_id == event_id))
    )
    connections = db.execute(
        select(TeamRequest.from_profile_id, TeamRequest.to_profile_id).where(
            TeamRequest.event_id == event_id,
            TeamRequest.status == "accepted",
        )
    ).all()
    adjacency = {profile_id: set() for profile_id in profile_ids}
    for first_id, second_id in connections:
        adjacency.setdefault(first_id, set()).add(second_id)
        adjacency.setdefault(second_id, set()).add(first_id)

    components = []
    unseen = set(adjacency)
    while unseen:
        first_id = unseen.pop()
        component = {first_id}
        pending = [first_id]
        while pending:
            current_id = pending.pop()
            neighbors = adjacency[current_id] & unseen
            unseen.difference_update(neighbors)
            component.update(neighbors)
            pending.extend(neighbors)
        components.append(component)
    return components


def accepted_team_for_profile(
    db: Session,
    event_id: int,
    profile_id: int,
) -> set[int]:
    for component in accepted_team_components(db, event_id):
        if profile_id in component:
            return component
    return {profile_id}


def largest_accepted_team_size(db: Session, event_id: int) -> int:
    return max(
        (len(component) for component in accepted_team_components(db, event_id)),
        default=0,
    )
