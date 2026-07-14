"""
services/search_service.py
============================
Thin orchestration layer over crud.search_notes that assembles the
paginated response schema returned by the /search endpoint.
"""
from sqlalchemy.orm import Session

import crud
import schemas
from services.note_service import note_to_list_item


def search(db: Session, query: schemas.SearchQuery) -> schemas.PaginatedNotes:
    notes, total = crud.search_notes(db, query)
    total, page, total_pages = crud.paginate_meta(total, query.page, query.page_size)
    return schemas.PaginatedNotes(
        items=[note_to_list_item(n) for n in notes],
        total=total,
        page=page,
        page_size=query.page_size,
        total_pages=total_pages,
    )
