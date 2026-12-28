import os
from pathlib import Path

from dotenv import load_dotenv
from sqlalchemy import create_engine, inspect, text
from sqlalchemy.orm import DeclarativeBase, sessionmaker


load_dotenv(Path(__file__).resolve().parents[1] / ".env")

DATABASE_URL = os.getenv("DATABASE_URL", "sqlite:///./matcher.db")
engine_options = {"connect_args": {"check_same_thread": False}} if DATABASE_URL.startswith("sqlite") else {}
engine = create_engine(DATABASE_URL, **engine_options)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


class Base(DeclarativeBase):
    pass


def initialize_database() -> None:
    Base.metadata.create_all(bind=engine)
    columns = {column["name"] for column in inspect(engine).get_columns("events")}
    with engine.begin() as connection:
        migrations = {
            "start_date": "ALTER TABLE events ADD COLUMN start_date VARCHAR(10) NOT NULL DEFAULT ''",
            "notes": "ALTER TABLE events ADD COLUMN notes VARCHAR(1000)",
            "external_url": "ALTER TABLE events ADD COLUMN external_url VARCHAR(2000)",
            "source_type": "ALTER TABLE events ADD COLUMN source_type VARCHAR(20) NOT NULL DEFAULT 'manual'",
            "source_label": "ALTER TABLE events ADD COLUMN source_label VARCHAR(200)",
        }
        for column, statement in migrations.items():
            if column not in columns:
                connection.execute(text(statement))


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
