import asyncio
from concurrent.futures import ThreadPoolExecutor
from threading import Barrier

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy import inspect, text
from sqlalchemy.orm import sessionmaker

from app.database import Base, get_db
from app import database, main
from app.main import app
from app.models import Event, Profile
from app.routers import events as events_router
from app.services.matcher import score_candidate


@pytest.fixture
def client(tmp_path):
    engine = create_engine(
        f"sqlite:///{tmp_path / 'test.db'}",
        connect_args={"check_same_thread": False},
    )
    testing_session = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    Base.metadata.create_all(bind=engine)

    def override_get_db():
        with testing_session() as db:
            yield db

    app.dependency_overrides[get_db] = override_get_db
    try:
        yield TestClient(app)
    finally:
        app.dependency_overrides.clear()
        Base.metadata.drop_all(bind=engine)
        engine.dispose()


def create_event(client: TestClient) -> dict:
    response = client.post(
        "/events",
        json={
            "name": "Community Build",
            "platform": "Local",
            "start_date": "2027-05-01",
            "deadline": "2027-05-10",
            "max_team_size": 4,
            "notes": "",
        },
    )
    assert response.status_code == 201
    assert response.json()["source_type"] == "manual"
    return response.json()


def create_profile(client: TestClient, event_id: int, name: str, skills: list[str]) -> dict:
    response = client.post(
        "/profiles",
        json={
            "event_id": event_id,
            "display_name": name,
            "role_desired": "Backend",
            "skills": skills,
            "timezone": "UTC",
            "availability_hours": 20,
        },
    )
    assert response.status_code == 201
    return response.json()


def test_score_rewards_complementary_roles_shared_skills_and_availability():
    requester = Profile(
        id=1,
        event_id=1,
        display_name="A",
        role_desired="Frontend",
        skills_json=["react", "python"],
        timezone="UTC",
        availability_hours=20,
    )
    candidate = Profile(
        id=2,
        event_id=1,
        display_name="B",
        role_desired="Backend",
        skills_json=["python", "sql", "api"],
        timezone="UTC",
        availability_hours=20,
    )
    result = score_candidate(requester, candidate)

    assert 0 <= result["score"] <= 100
    assert result["score"] == 72
    assert result["role_score"] == 40
    assert result["skill_score"] == 12
    assert result["availability_score"] == 20
    assert result["role_score"] + result["skill_score"] + result["availability_score"] == result["score"]
    assert 0 <= result["role_score"] <= 40
    assert 0 <= result["skill_score"] <= 40
    assert 0 <= result["availability_score"] <= 20
    assert result["overlapping_skills"] == ["python"]
    assert result["missing_skills_filled"] == ["api", "sql"]
    assert result["complementary_role"] is True
    assert "complements" in result["reason"]


def test_score_is_bounded_and_same_role_is_not_complementary():
    profile = Profile(
        id=1,
        event_id=1,
        display_name="A",
        role_desired="Frontend",
        skills_json=["react"],
        timezone="UTC",
        availability_hours=10,
    )
    same_role = Profile(
        id=2,
        event_id=1,
        display_name="B",
        role_desired="Frontend",
        skills_json=["react"],
        timezone="UTC",
        availability_hours=10,
    )
    result = score_candidate(profile, same_role)

    assert result["score"] == 24
    assert result["complementary_role"] is False


def test_event_patch_updates_name_and_dates(client: TestClient):
    event = create_event(client)

    response = client.patch(
        f"/events/{event['id']}",
        json={"name": "Summer Hack", "start_date": "2027-06-02", "deadline": "2027-06-20"},
    )

    assert response.status_code == 200
    assert response.json()["name"] == "Summer Hack"
    assert response.json()["start_date"] == "2027-06-02"
    assert response.json()["deadline"] == "2027-06-20"


def test_startup_migrates_existing_events_without_adding_seed_data(tmp_path, monkeypatch):
    engine = create_engine(f"sqlite:///{tmp_path / 'legacy.db'}")
    with engine.begin() as connection:
        connection.execute(
            text(
                "CREATE TABLE events (id INTEGER PRIMARY KEY, name VARCHAR(160) NOT NULL, "
                "platform VARCHAR(80) NOT NULL, deadline VARCHAR(80) NOT NULL, "
                "max_team_size INTEGER NOT NULL)"
            )
        )
        connection.execute(
            text(
                "INSERT INTO events (name, platform, deadline, max_team_size) "
                "VALUES ('Existing event', 'Local', '2027-08-01', 4)"
            )
        )
    monkeypatch.setattr(database, "engine", engine)

    async def start_and_stop():
        async with main.lifespan(app):
            pass

    asyncio.run(start_and_stop())

    with engine.connect() as connection:
        columns = {column["name"] for column in inspect(engine).get_columns("events")}
        event = connection.execute(
            text("SELECT name, start_date, notes, source_type FROM events")
        ).one()
        profiles = connection.execute(text("SELECT COUNT(*) FROM profiles")).scalar_one()

    assert {
        "start_date",
        "notes",
        "external_url",
        "source_type",
        "source_label",
    } <= columns
    assert event == ("Existing event", "", None, "manual")
    assert profiles == 0
    engine.dispose()


def test_profile_patch_normalizes_skills_and_updates_matches(client: TestClient):
    event = create_event(client)
    requester = create_profile(client, event["id"], "Builder", ["python"])
    candidate = create_profile(client, event["id"], "Teammate", ["go"])

    response = client.patch(
        f"/profiles/{candidate['id']}",
        json={
            "display_name": "Updated Teammate",
            "skills": [" Python ", "PYTHON", " SQL "],
        },
    )
    matches = client.get(f"/matches/{requester['id']}")

    assert response.status_code == 200
    assert response.json()["skills"] == ["python", "sql"]
    assert matches.status_code == 200
    assert matches.json()[0]["display_name"] == "Updated Teammate"
    assert matches.json()[0]["overlapping_skills"] == ["python"]
    assert matches.json()[0]["role_score"] + matches.json()[0]["skill_score"] + matches.json()[0]["availability_score"] == matches.json()[0]["score"]
    assert matches.json()[0]["missing_skills_filled"] == ["sql"]


def test_profile_delete_cleans_requests_and_request_can_be_deleted(client: TestClient):
    event = create_event(client)
    sender = create_profile(client, event["id"], "Sender", ["python"])
    recipient = create_profile(client, event["id"], "Recipient", ["design"])
    created = client.post(
        "/team-requests",
        json={
            "event_id": event["id"],
            "from_profile_id": sender["id"],
            "to_profile_id": recipient["id"],
            "note": "Hello",
        },
    )
    assert created.status_code == 201

    deleted_profile = client.delete(f"/profiles/{recipient['id']}")
    assert deleted_profile.status_code == 204
    assert client.get(
        f"/team-requests?event_id={event['id']}&profile_id={sender['id']}"
    ).json() == []

    replacement = create_profile(client, event["id"], "Replacement", ["design"])
    second_request = client.post(
        "/team-requests",
        json={
            "event_id": event["id"],
            "from_profile_id": sender["id"],
            "to_profile_id": replacement["id"],
            "note": "Let's connect",
        },
    )
    deleted_request = client.delete(f"/team-requests/{second_request.json()['id']}")

    assert deleted_request.status_code == 204
    assert client.get(
        f"/team-requests?event_id={event['id']}&profile_id={sender['id']}"
    ).json() == []


def test_duplicate_pending_request_is_rejected_in_either_direction(client: TestClient):
    event = create_event(client)
    first = create_profile(client, event["id"], "A", ["react"])
    second = create_profile(client, event["id"], "B", ["python"])
    payload = {
        "event_id": event["id"],
        "from_profile_id": first["id"],
        "to_profile_id": second["id"],
        "note": "Let's team up",
    }

    first_response = client.post("/team-requests", json=payload)
    duplicate_response = client.post(
        "/team-requests",
        json={
            **payload,
            "from_profile_id": second["id"],
            "to_profile_id": first["id"],
        },
    )

    assert first_response.status_code == 201
    assert duplicate_response.status_code == 409


def test_pending_request_note_edit_status_transition_and_event_cascade(client: TestClient):
    event = create_event(client)
    other_event = create_event(client)
    first = create_profile(client, event["id"], "Sender", ["react"])
    second = create_profile(client, event["id"], "Recipient", ["python"])
    request = client.post(
        "/team-requests",
        json={
            "event_id": event["id"],
            "from_profile_id": first["id"],
            "to_profile_id": second["id"],
            "note": "Original",
        },
    ).json()

    edited = client.patch(
        f"/team-requests/{request['id']}/note",
        json={"note": " Updated note "},
    )
    accepted = client.patch(
        f"/team-requests/{request['id']}",
        json={"status": "accepted"},
    )
    locked_note = client.patch(
        f"/team-requests/{request['id']}/note",
        json={"note": "Too late"},
    )
    removed_event = client.delete(f"/events/{event['id']}")

    assert edited.status_code == 200
    assert edited.json()["note"] == "Updated note"
    assert accepted.status_code == 200
    assert accepted.json()["status"] == "accepted"
    assert locked_note.status_code == 400
    assert removed_event.status_code == 204
    assert client.get("/events").json() == [other_event]
    assert client.get("/profiles", params={"event_id": event["id"]}).json() == []
    assert client.get(
        f"/team-requests?event_id={event['id']}&profile_id={first['id']}"
    ).json() == []


def test_accepting_at_team_size_cap_returns_conflict_and_keeps_request_pending(client: TestClient):
    event = create_event(client)
    client.patch(f"/events/{event['id']}", json={"max_team_size": 2})
    first = create_profile(client, event["id"], "First", ["python"])
    second = create_profile(client, event["id"], "Second", ["design"])
    third = create_profile(client, event["id"], "Third", ["data"])

    accepted_request = client.post(
        "/team-requests",
        json={
            "event_id": event["id"],
            "from_profile_id": first["id"],
            "to_profile_id": second["id"],
        },
    ).json()
    pending_request = client.post(
        "/team-requests",
        json={
            "event_id": event["id"],
            "from_profile_id": first["id"],
            "to_profile_id": third["id"],
        },
    ).json()
    accepted = client.patch(
        f"/team-requests/{accepted_request['id']}",
        json={"status": "accepted"},
    )
    over_cap = client.patch(
        f"/team-requests/{pending_request['id']}",
        json={"status": "accepted"},
    )
    requests = client.get(
        f"/team-requests?event_id={event['id']}&profile_id={first['id']}"
    ).json()

    assert accepted.status_code == 200
    assert over_cap.status_code == 409
    assert "max 2 members" in over_cap.json()["detail"]
    assert {request["id"]: request["status"] for request in requests} == {
        accepted_request["id"]: "accepted",
        pending_request["id"]: "pending",
    }


def test_concurrent_acceptances_cannot_oversubscribe_team_cap(client: TestClient):
    event = create_event(client)
    client.patch(f"/events/{event['id']}", json={"max_team_size": 2})
    first = create_profile(client, event["id"], "Anchor", ["python"])
    second = create_profile(client, event["id"], "Teammate B", ["design"])
    third = create_profile(client, event["id"], "Teammate C", ["data"])
    requests = [
        client.post(
            "/team-requests",
            json={
                "event_id": event["id"],
                "from_profile_id": first["id"],
                "to_profile_id": teammate["id"],
            },
        ).json()
        for teammate in (second, third)
    ]
    barrier = Barrier(2)

    def accept_request(request_id: int) -> int:
        concurrent_client = TestClient(app)
        barrier.wait()
        return concurrent_client.patch(
            f"/team-requests/{request_id}",
            json={"status": "accepted"},
        ).status_code

    with ThreadPoolExecutor(max_workers=2) as executor:
        outcomes = list(
            executor.map(accept_request, [request["id"] for request in requests])
        )

    current_requests = client.get(
        f"/team-requests?event_id={event['id']}&profile_id={first['id']}"
    ).json()
    assert sorted(outcomes) == [200, 409]
    assert sum(request["status"] == "accepted" for request in current_requests) == 1
    assert sum(request["status"] == "pending" for request in current_requests) == 1


def test_platform_directory_and_curated_presets(client: TestClient):
    platforms = client.get("/events/platforms")
    presets = client.get("/events/presets")

    assert platforms.status_code == 200
    assert "Unstop" in platforms.json()
    assert "Major League Hacking (MLH)" in platforms.json()
    assert "Other" == platforms.json()[-1]
    assert presets.status_code == 200
    assert presets.json()
    assert all(
        {
            "name",
            "platform",
            "start_date",
            "deadline",
            "max_team_size",
            "external_url",
            "source_label",
            "notes",
        }
        <= preset.keys()
        for preset in presets.json()
    )


def test_preset_endpoint_reports_missing_and_invalid_files(client: TestClient, tmp_path, monkeypatch):
    missing_file = tmp_path / "missing.json"
    monkeypatch.setattr(events_router, "PRESETS_PATH", missing_file)
    missing = client.get("/events/presets")
    assert missing.status_code == 404
    assert "not found" in missing.json()["detail"].lower()

    missing_file.write_text("{ invalid json", encoding="utf-8")
    invalid = client.get("/events/presets")
    assert invalid.status_code == 500
    assert "invalid json" in invalid.json()["detail"].lower()


def test_import_events_marks_source_and_skips_duplicate_names_or_urls(client: TestClient):
    imported_event = {
        "name": "Open Build Weekend",
        "platform": "Devfolio",
        "start_date": "2027-05-01",
        "deadline": "2027-05-02",
        "max_team_size": 4,
        "external_url": "https://example.test/events/open-build",
        "source_label": "Verified source",
        "notes": "Check organizer updates.",
    }

    response = client.post(
        "/events/import",
        json={
            "events": [
                imported_event,
                {
                    **imported_event,
                    "name": "  open build weekend ",
                    "external_url": "https://different.test/event",
                },
                {
                    **imported_event,
                    "name": "Different event name",
                    "platform": "Other",
                },
            ]
        },
    )

    assert response.status_code == 200
    assert response.json()["imported"] == 1
    assert response.json()["skipped"] == 2
    assert response.json()["items"][0]["source_type"] == "imported"
    assert response.json()["items"][0]["external_url"] == imported_event["external_url"]

    repeated = client.post("/events/import", json={"events": [imported_event]})
    assert repeated.json()["imported"] == 0
    assert repeated.json()["skipped"] == 1
