"""
dependencies.py
================
Shared FastAPI dependencies: database session, path-parameter resolvers,
and a very small in-memory rate limiter.
"""
import time
from collections import defaultdict, deque

from fastapi import Depends, HTTPException, Request, status
from sqlalchemy.orm import Session

import crud
import models
from config import settings
from database import get_db

# Re-exported for convenience so routers only need `from dependencies import ...`
DbSession = Session


def get_note_or_404(note_id: str, db: Session = Depends(get_db)) -> models.Note:
    note = crud.get_note(db, note_id)
    if note is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Note '{note_id}' not found")
    return note


def get_folder_or_404(folder_id: str, db: Session = Depends(get_db)) -> models.Folder:
    folder = crud.get_folder(db, folder_id)
    if folder is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Folder '{folder_id}' not found")
    return folder


class SimpleRateLimiter:
    """
    A minimal sliding-window rate limiter keyed by client IP.

    This is intentionally lightweight (in-memory, per-process) - suitable for
    a single-instance deployment or local development. For multi-instance
    production deployments, replace with a Redis-backed limiter (e.g. via
    the `slowapi` package already included in requirements.txt).
    """

    def __init__(self, max_requests: int, window_seconds: int = 60):
        self.max_requests = max_requests
        self.window_seconds = window_seconds
        self._hits: dict[str, deque] = defaultdict(deque)

    def check(self, key: str) -> None:
        now = time.time()
        window = self._hits[key]
        while window and now - window[0] > self.window_seconds:
            window.popleft()
        if len(window) >= self.max_requests:
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Rate limit exceeded. Please slow down and try again shortly.",
            )
        window.append(now)


rate_limiter = SimpleRateLimiter(max_requests=settings.rate_limit_per_minute, window_seconds=60)


def enforce_rate_limit(request: Request) -> None:
    client_key = request.client.host if request.client else "unknown"
    rate_limiter.check(client_key)
