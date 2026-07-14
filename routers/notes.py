"""
routers/notes.py
=================
REST endpoints for notes: create, read, update, delete, duplicate,
archive, favorite, restore, and history retrieval.
"""
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

import crud
import schemas
from database import get_db
from dependencies import get_note_or_404
from services import note_service

router = APIRouter(prefix="/api/notes", tags=["Notes"])


@router.post("", response_model=schemas.NoteRead, status_code=status.HTTP_201_CREATED,
             summary="Create a new note")
def create_note(payload: schemas.NoteCreate, db: Session = Depends(get_db)) -> schemas.NoteRead:
    if payload.folder_id and crud.get_folder(db, payload.folder_id) is None:
        raise HTTPException(status_code=404, detail=f"Folder '{payload.folder_id}' not found")
    note = note_service.create_note(db, payload)
    return note_service.note_to_read_schema(note)


@router.get("", response_model=list[schemas.NoteListItem], summary="List active notes")
def list_notes(db: Session = Depends(get_db)) -> list[schemas.NoteListItem]:
    query = schemas.SearchQuery(status=schemas.NoteStatus.ACTIVE, page_size=100)
    notes, _ = crud.search_notes(db, query)
    return [note_service.note_to_list_item(n) for n in notes]


@router.get("/favorites", response_model=list[schemas.NoteListItem], summary="List favorite notes")
def list_favorite_notes(db: Session = Depends(get_db)) -> list[schemas.NoteListItem]:
    notes = crud.list_favorites(db)
    return [note_service.note_to_list_item(n) for n in notes]


@router.get("/archived", response_model=list[schemas.NoteListItem], summary="List archived notes")
def list_archived_notes(db: Session = Depends(get_db)) -> list[schemas.NoteListItem]:
    query = schemas.SearchQuery(status=schemas.NoteStatus.ARCHIVED, page_size=100)
    notes, _ = crud.search_notes(db, query)
    return [note_service.note_to_list_item(n) for n in notes]


@router.get("/trash", response_model=list[schemas.NoteListItem], summary="List deleted (trashed) notes")
def list_trashed_notes(db: Session = Depends(get_db)) -> list[schemas.NoteListItem]:
    query = schemas.SearchQuery(status=schemas.NoteStatus.DELETED, page_size=100)
    notes, _ = crud.search_notes(db, query)
    return [note_service.note_to_list_item(n) for n in notes]


@router.get("/{note_id}", response_model=schemas.NoteRead, summary="Get a single note")
def get_note(note=Depends(get_note_or_404)) -> schemas.NoteRead:
    return note_service.note_to_read_schema(note)


@router.put("/{note_id}", response_model=schemas.NoteRead, summary="Update a note")
def update_note(
    payload: schemas.NoteUpdate, note=Depends(get_note_or_404), db: Session = Depends(get_db)
) -> schemas.NoteRead:
    if payload.folder_id and crud.get_folder(db, payload.folder_id) is None:
        raise HTTPException(status_code=404, detail=f"Folder '{payload.folder_id}' not found")
    note = note_service.update_note(db, note, payload)
    return note_service.note_to_read_schema(note)


@router.delete("/{note_id}", status_code=status.HTTP_204_NO_CONTENT, summary="Soft-delete (trash) a note")
def delete_note(note=Depends(get_note_or_404), db: Session = Depends(get_db)) -> None:
    note_service.soft_delete_note(db, note)


@router.delete("/{note_id}/permanent", status_code=status.HTTP_204_NO_CONTENT,
               summary="Permanently delete a note (irreversible)")
def permanently_delete_note(note=Depends(get_note_or_404), db: Session = Depends(get_db)) -> None:
    crud.hard_delete_note(db, note)


@router.post("/{note_id}/duplicate", response_model=schemas.NoteRead, status_code=status.HTTP_201_CREATED,
             summary="Duplicate a note")
def duplicate_note(note=Depends(get_note_or_404), db: Session = Depends(get_db)) -> schemas.NoteRead:
    copy = note_service.duplicate_note(db, note)
    return note_service.note_to_read_schema(copy)


@router.post("/{note_id}/archive", response_model=schemas.NoteRead, summary="Archive a note")
def archive_note(note=Depends(get_note_or_404), db: Session = Depends(get_db)) -> schemas.NoteRead:
    note = note_service.archive_note(db, note)
    return note_service.note_to_read_schema(note)


@router.post("/{note_id}/restore", response_model=schemas.NoteRead,
             summary="Restore an archived or trashed note")
def restore_note(note=Depends(get_note_or_404), db: Session = Depends(get_db)) -> schemas.NoteRead:
    note = note_service.restore_note(db, note)
    return note_service.note_to_read_schema(note)


@router.post("/{note_id}/favorite", summary="Toggle favorite status on a note")
def toggle_favorite(note=Depends(get_note_or_404), db: Session = Depends(get_db)) -> dict:
    is_favorite = note_service.toggle_favorite(db, note)
    return {"note_id": note.id, "is_favorite": is_favorite}


@router.get("/{note_id}/history", response_model=list[schemas.HistoryRead], summary="Get note revision history")
def get_note_history(note=Depends(get_note_or_404), db: Session = Depends(get_db)) -> list[schemas.HistoryRead]:
    return crud.get_note_history(db, note.id)
