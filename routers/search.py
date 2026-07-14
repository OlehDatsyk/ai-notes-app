"""
routers/search.py
==================
Search endpoints: full-text search with filtering, sorting, and pagination,
plus a lightweight tag listing endpoint.
"""
from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

import crud
import schemas
from database import get_db
from services import search_service

router = APIRouter(prefix="/api/search", tags=["Search"])


@router.get("", response_model=schemas.PaginatedNotes, summary="Search notes")
def search_notes(
    q: str | None = Query(default=None, description="Full-text query across title and content"),
    folder_id: str | None = Query(default=None, description="Filter by folder"),
    tags: list[str] | None = Query(default=None, description="Filter by one or more tag names"),
    status_filter: schemas.NoteStatus | None = Query(default=None, alias="status"),
    is_favorite: bool | None = Query(default=None),
    sort_by: schemas.SortField = Query(default=schemas.SortField.UPDATED_AT),
    sort_order: schemas.SortOrder = Query(default=schemas.SortOrder.DESC),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_db),
) -> schemas.PaginatedNotes:
    query = schemas.SearchQuery(
        q=q, folder_id=folder_id, tag_names=tags, status=status_filter, is_favorite=is_favorite,
        sort_by=sort_by, sort_order=sort_order, page=page, page_size=page_size,
    )
    return search_service.search(db, query)


@router.get("/tags", response_model=list[schemas.TagRead], summary="List all tags")
def list_tags(db: Session = Depends(get_db)) -> list[schemas.TagRead]:
    return crud.list_tags(db)
