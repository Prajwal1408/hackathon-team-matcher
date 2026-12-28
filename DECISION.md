# Architecture Decisions

## 1. Modular Monolith over Microservices

The backend is one deployable FastAPI application with clear internal boundaries: `routers/` handle HTTP, `services/` hold matching behavior, `schemas.py` validates API data, and `models.py` defines persistence. This keeps local setup and iteration simple without coupling unrelated responsibilities into one module. The trade-off is that scaling components independently is deferred until there is a measured need.

## 2. Deterministic Weighted Scoring over Live LLM Calls

Matching uses deterministic role, skill, and availability weights. The local calculation avoids network calls, API costs, and non-reproducible responses; component scores and `missing_skills_filled` make the result explainable and testable. The invariant is:

```text
role_score + skill_score + availability_score == score
```

The implementation is designed to be lightweight for the MVP; a formal sub-10ms performance benchmark is not currently part of the test suite.

## 3. Atomic Transaction Check for Team Size Caps

`PATCH /team-requests/{request_id}` starts a SQLite `BEGIN IMMEDIATE` transaction before reading acceptance state. It calculates the distinct members in the accepted-request components being joined, checks the event's `max_team_size`, and updates the request only if the cap remains satisfied. SQLite serializes competing writers, so simultaneous acceptances cannot both pass a stale capacity check. A full team receives HTTP 409 and the request remains pending.

## 4. JSON Preset Importer over Web Scraping

The importer reads the curated `backend/data/hackathons.json` file and stores selected listings through `POST /events/import`. Duplicate event names/platform pairs and matching external URLs are skipped. Keeping the catalog local avoids brittle HTML scraping, platform rate limits, and blocked requests; imported events are ordinary editable event records.

## 5. SQLite for Development with SQLAlchemy ORM

SQLite provides zero-setup local persistence. SQLAlchemy separates application queries from SQLite-specific model access, leaving a straightforward path to PostgreSQL (for example, Supabase) if the deployment needs it. Today, the SQLite URL is a constant in `backend/app/database.py`; environment-driven `DATABASE_URL` configuration is a future setup improvement, not an existing setting.

## 6. Deferred Authentication

Authentication and OAuth are intentionally excluded from this local MVP. Profile switching keeps the collaboration flow easy to demo and test. OAuth/JWT authentication, ownership checks, and authorization boundaries are future production milestones.
