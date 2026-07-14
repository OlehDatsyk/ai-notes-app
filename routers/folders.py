"""
routers/folders.py
===================
REST endpoints for folders: create, list, update, delete.
"""
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

import crud
import schemas
from database import get_db
from dependencies import get_folder_or_404

router = APIRouter(prefix="/api/folders", tags=["Folders"])


@router.post("", response_model=schemas.FolderRead, status_code=status.HTTP_201_CREATED,
             summary="Create a new folder")
def create_folder(payload: schemas.FolderCreate, db: Session = Depends(get_db)) -> schemas.FolderRead:
    try:
        folder = crud.create_folder(db, payload)
    except Exception as exc:  # noqa: BLE001
        db.rollback()
        raise HTTPException(status_code=409, detail="A folder with that name already exists") from exc
    result = schemas.FolderRead.model_validate(folder)
    result.note_count = 0
    return result


@router.get("", response_model=list[schemas.FolderRead], summary="List all folders")
def list_folders(db: Session = Depends(get_db)) -> list[schemas.FolderRead]:
    folders = crud.list_folders(db)
    results = []
    for folder in folders:
        item = schemas.FolderRead.model_validate(folder)
        item.note_count = crud.folder_note_count(db, folder.id)
        results.append(item)
    return results


@router.get("/{folder_id}", response_model=schemas.FolderRead, summary="Get a single folder")
def get_folder(folder=Depends(get_folder_or_404), db: Session = Depends(get_db)) -> schemas.FolderRead:
    item = schemas.FolderRead.model_validate(folder)
    item.note_count = crud.folder_note_count(db, folder.id)
    return item


@router.put("/{folder_id}", response_model=schemas.FolderRead, summary="Update a folder")
def update_folder(
    payload: schemas.FolderUpdate, folder=Depends(get_folder_or_404), db: Session = Depends(get_db)
) -> schemas.FolderRead:
    folder = crud.update_folder(db, folder, payload)
    item = schemas.FolderRead.model_validate(folder)
    item.note_count = crud.folder_note_count(db, folder.id)
    return item


@router.delete("/{folder_id}", status_code=status.HTTP_204_NO_CONTENT, summary="Delete a folder")
def delete_folder(folder=Depends(get_folder_or_404), db: Session = Depends(get_db)) -> None:
    crud.delete_folder(db, folder)
