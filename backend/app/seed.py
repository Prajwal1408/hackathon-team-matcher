from sqlalchemy import select
from sqlalchemy.orm import Session

from .models import Event, Profile


def seed_data(db: Session) -> None:
    if db.scalar(select(Event.id).limit(1)) is not None:
        return

    events = [
        Event(
            name="Global Impact Hackathon",
            platform="Devpost",
            start_date="2027-03-01",
            deadline="2027-03-15",
            max_team_size=4,
        ),
        Event(
            name="AI for Good Challenge",
            platform="MLH",
            start_date="2027-03-20",
            deadline="2027-04-02",
            max_team_size=5,
        ),
    ]
    db.add_all(events)
    db.flush()

    participants = [
        ("Ava Chen", "Frontend", ["react", "typescript", "accessibility", "figma"], "America/Los_Angeles", 18),
        ("Noah Patel", "Backend", ["python", "fastapi", "postgresql", "docker"], "America/Los_Angeles", 22),
        ("Mia Thompson", "Product Designer", ["figma", "user research", "prototyping", "accessibility"], "America/New_York", 16),
        ("Ethan Kim", "Machine Learning", ["python", "pytorch", "data science", "scikit-learn"], "America/Chicago", 20),
        ("Sofia Garcia", "Full Stack", ["react", "node.js", "typescript", "mongodb"], "Europe/London", 14),
        ("Liam Okafor", "Data Engineer", ["python", "sql", "etl", "analytics"], "Europe/London", 24),
        ("Priya Shah", "Frontend", ["vue", "javascript", "css", "figma"], "Asia/Kolkata", 12),
        ("Oliver Reed", "Backend", ["go", "api design", "postgresql", "cloud"], "America/New_York", 19),
    ]
    db.add_all(
        [
            Profile(
                event_id=events[index // 4].id,
                display_name=name,
                role_desired=role,
                skills_json=skills,
                timezone=timezone,
                availability_hours=hours,
            )
            for index, (name, role, skills, timezone, hours) in enumerate(participants)
        ]
    )
    db.commit()


if __name__ == "__main__":
    from .database import SessionLocal, initialize_database

    initialize_database()
    with SessionLocal() as session:
        seed_data(session)
