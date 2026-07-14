"""
database.py
===========
SQLAlchemy engine, session factory, and declarative base.

Supports both SQLite (default, zero-config) and PostgreSQL (production).
The only thing that needs to change to switch databases is the
DATABASE_URL environment variable - no code changes required.
"""
from contextlib import contextmanager
from typing import Generator

from sqlalchemy import create_engine, event
from sqlalchemy.orm import DeclarativeBase, sessionmaker
from sqlalchemy.pool import StaticPool

from config import settings

# ---------------------------------------------------------------------------
# Engine configuration
# ---------------------------------------------------------------------------
connect_args = {}
engine_kwargs = {"echo": False, "future": True}

if settings.is_sqlite:
    # check_same_thread=False allows SQLite to be used across FastAPI's
    # threaded request handling (safe here because we use one connection
    # per request via the session dependency).
    connect_args = {"check_same_thread": False}

    # In-memory SQLite (used by the test-suite) needs a StaticPool so that
    # every connection shares the same in-memory database.
    if ":memory:" in settings.database_url:
        engine_kwargs["poolclass"] = StaticPool
else:
    # Sensible production defaults for PostgreSQL connection pooling.
    engine_kwargs.update(pool_size=10, max_overflow=20, pool_pre_ping=True)

engine = create_engine(settings.database_url, connect_args=connect_args, **engine_kwargs)


@event.listens_for(engine, "connect")
def _set_sqlite_pragma(dbapi_connection, connection_record):
    """Enable foreign-key enforcement and sane defaults on SQLite connections."""
    if settings.is_sqlite:
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.execute("PRAGMA journal_mode=WAL")
        cursor.close()


SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine, future=True)


class Base(DeclarativeBase):
    """Declarative base class shared by every ORM model."""
    pass


def get_db() -> Generator:
    """
    FastAPI dependency that yields a database session and guarantees
    it is closed after the request completes, even on error.
    """
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


@contextmanager
def get_db_context():
    """Context-manager version of get_db, for use outside of FastAPI routes
    (e.g. scripts, background jobs, tests)."""
    db = SessionLocal()
    try:
        yield db
        db.commit()
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()


def init_db() -> None:
    """Create all tables. Used for quick-start / SQLite dev workflows.
    In production, prefer Alembic migrations (see alembic/)."""
    import models  # noqa: F401  (ensure models are registered on Base.metadata)
    Base.metadata.create_all(bind=engine)
