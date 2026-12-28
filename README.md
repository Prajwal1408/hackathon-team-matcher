# Hackathon Team & Skill Matcher

A full-stack modular monolith for finding hackathon teammates with deterministic skill matching, team-size enforcement, and curated event imports.

## Features

- **Editable events, profiles, and team requests:** create, view, update, and delete records, with an empty-state-first experience and no demo data automatically inserted at startup.
- **Curated hackathon imports:** select from [`backend/data/hackathons.json`](backend/data/hackathons.json), review source links, filter by platform, and import without duplicates. The platform directory includes Unstop, Devfolio, Devpost, Hack2skill, HackerEarth, MLH, DoraHacks, lablab.ai, Kaggle, Luma, and more.
- **Transparent matching:** deterministic weighted scoring returns `role_score`, `skill_score`, `availability_score`, shared skills, and `missing_skills_filled` so users can see why a match ranked.
- **Canonical matching inputs:** role choices and common skill aliases are normalized; IANA time zones (including `IST` → `Asia/Kolkata`) are scored by offset distance.
- **Team-size enforcement:** accepting a request checks the merged accepted team size inside a serialized SQLite transaction. If the event's `max_team_size` would be exceeded, the API returns HTTP 409 and leaves the request pending. Event edits cannot set a cap below an accepted team.
- **My Team and gap analysis:** accepted teammates, open seats, and roles/skills available from other event participants appear in a dedicated view. Match cards highlight candidates who fill those gaps.
- **Request workflow:** send invitations, edit pending notes, accept or decline requests, and withdraw or delete them.
- **On-demand demo data:** startup never inserts sample records. `POST /seed` loads the optional sample set only when the events table is empty, leaving existing event data untouched.
- **Environment configuration:** database URL, CORS origins, and frontend API base URL can be set in the backend/frontend `.env.example` files.

## Tech Stack

- **Frontend:** React, Vite, Tailwind CSS
- **Backend:** Python, FastAPI, Pydantic v2, SQLAlchemy 2.0
- **Database:** SQLite for local development; SQLAlchemy keeps the persistence layer adaptable to PostgreSQL
- **Tests:** Pytest and FastAPI `TestClient`

## Architecture

```text
┌─────────────────────────────┐
│ React SPA                   │
│ Vite + Tailwind             │
└──────────────┬──────────────┘
               │ HTTP / JSON
               ▼
┌─────────────────────────────┐
│ FastAPI modular monolith    │
│                             │
│ routers/ ─ API endpoints    │
│ services/ ─ matching logic  │
│ schemas.py ─ Pydantic data  │
│ models.py ─ SQLAlchemy ORM  │
└──────────────┬──────────────┘
               │ SQLAlchemy
               ▼
┌─────────────────────────────┐
│ SQLite (matcher.db)         │
│ events · profiles           │
│ team_requests               │
└─────────────────────────────┘
```

## API Endpoints

| Method | Route | Description |
| --- | --- | --- |
| `GET` | `/events` | List events |
| `POST` | `/events` | Create an event |
| `GET` | `/events/platforms` | List supported platforms |
| `GET` | `/events/presets` | Read the curated local preset catalog |
| `POST` | `/events/import` | Import selected presets, skipping duplicates |
| `PATCH` | `/events/{event_id}` | Update an event |
| `DELETE` | `/events/{event_id}` | Delete an event and dependent records |
| `GET` | `/profiles?event_id={id}` | List profiles, optionally filtered by event |
| `GET` | `/profiles/options` | Return role, timezone, and canonical skill suggestions |
| `POST` | `/profiles` | Create a profile |
| `PATCH` | `/profiles/{profile_id}` | Update a profile |
| `DELETE` | `/profiles/{profile_id}` | Delete a profile and its requests |
| `GET` | `/matches/{profile_id}` | Return ranked matches with score breakdowns |
| `GET` | `/teams/{profile_id}` | Return accepted teammates, seats, and skill gaps |
| `GET` | `/team-requests?event_id={id}&profile_id={id}` | List incoming and outgoing requests |
| `POST` | `/team-requests` | Create a team request |
| `PATCH` | `/team-requests/{request_id}` | Accept or decline a pending request |
| `PATCH` | `/team-requests/{request_id}/note` | Edit a pending request note |
| `DELETE` | `/team-requests/{request_id}` | Delete or withdraw a request |
| `POST` | `/seed` | Load sample data on demand if no events exist |

Interactive API documentation is available at `http://127.0.0.1:8000/docs` while the backend is running.

## Local Setup

Start the backend and frontend in separate terminals. The backend creates or migrates tables on startup but never automatically adds sample events or profiles. Copy the relevant `.env.example` to `.env` to override the local defaults. `DATABASE_URL` defaults to SQLite; `CORS_ORIGINS` is a comma-separated origin list; Vite reads `VITE_API_URL`.

### Terminal 1 — Backend (PowerShell)

Run from the project root:

```powershell
cd .\backend
Copy-Item .env.example .env
py -3 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
pytest
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

### Terminal 1 — Backend (Bash)

Run from the project root:

```bash
cd backend
cp .env.example .env
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
pytest
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

### Terminal 2 — Frontend (PowerShell)

Run from the project root:

```powershell
cd .\frontend
Copy-Item .env.example .env
npm install
npm run dev -- --host localhost --port 5173
```

### Terminal 2 — Frontend (Bash)

Run from the project root:

```bash
cd frontend
cp .env.example .env
npm install
npm run dev -- --host localhost --port 5173
```

Open `http://localhost:5173` in your browser.

## Screenshots

Add screenshots under `docs/screenshots/` and use these references:

![Events and imports](docs/screenshots/events.png)
![Match score breakdown](docs/screenshots/matches.png)
![Team requests](docs/screenshots/requests.png)
