"""
routers/ai.py
==============
REST endpoints exposing every AI-powered writing feature: summarize,
improve writing, fix grammar, rewrite, expand, shorten, translate,
action items, key points, meeting notes, study notes, flashcards, quiz.

Two entry points are provided:
  - POST /api/ai/generate  - synchronous, returns the full result (text or JSON)
  - POST /api/ai/stream    - Server-Sent-Events stream of text chunks
                              (free-text actions only)
"""
import json

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session

import crud
import schemas
from database import get_db
from dependencies import enforce_rate_limit
from logging_config import ai_logger
from services import note_service
from services.ai_service import (
    STRUCTURED_ACTIONS,
    AIServiceError,
    run_ai_action,
    stream_ai_action,
)

router = APIRouter(prefix="/api/ai", tags=["AI"], dependencies=[Depends(enforce_rate_limit)])


@router.post("/generate", response_model=schemas.AIResponse, summary="Run an AI writing action")
def generate(payload: schemas.AIRequest, db: Session = Depends(get_db)) -> schemas.AIResponse:
    if payload.action == schemas.AIAction.TRANSLATE and not payload.target_language:
        raise HTTPException(status_code=422, detail="target_language is required for the 'translate' action")

    try:
        result_text, result_json = run_ai_action(
            action=payload.action.value,
            text=payload.text,
            target_language=payload.target_language,
            tone=payload.tone,
        )
    except AIServiceError as exc:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc)) from exc
    except Exception as exc:  # noqa: BLE001
        ai_logger.error("AI action failed: action=%s error=%s", payload.action, exc)
        raise HTTPException(status_code=502, detail="The AI provider returned an error. Please try again.") from exc

    saved_note_id = None
    if payload.note_id and result_text:
        note = crud.get_note(db, payload.note_id)
        if note is None:
            raise HTTPException(status_code=404, detail=f"Note '{payload.note_id}' not found")
        note = note_service.apply_ai_result_to_note(db, note, result_text, payload.action.value)
        saved_note_id = note.id

    return schemas.AIResponse(
        action=payload.action,
        result_text=result_text,
        result_json=result_json,
        model=_current_model_name(),
        note_id=saved_note_id,
    )


@router.post("/stream", summary="Stream an AI writing action as Server-Sent Events")
async def stream(payload: schemas.AIRequest):
    if payload.action in STRUCTURED_ACTIONS:
        raise HTTPException(
            status_code=422,
            detail=f"Action '{payload.action.value}' produces structured output and cannot be streamed.",
        )
    if payload.action == schemas.AIAction.TRANSLATE and not payload.target_language:
        raise HTTPException(status_code=422, detail="target_language is required for the 'translate' action")

    async def event_generator():
        try:
            async for chunk in stream_ai_action(
                action=payload.action.value,
                text=payload.text,
                target_language=payload.target_language,
                tone=payload.tone,
            ):
                yield f"data: {json.dumps({'delta': chunk})}\n\n"
            yield f"data: {json.dumps({'done': True})}\n\n"
        except AIServiceError as exc:
            yield f"data: {json.dumps({'error': str(exc)})}\n\n"
        except Exception as exc:  # noqa: BLE001
            ai_logger.error("AI streaming failed: action=%s error=%s", payload.action, exc)
            yield f"data: {json.dumps({'error': 'The AI provider returned an error.'})}\n\n"

    return StreamingResponse(event_generator(), media_type="text/event-stream")


def _current_model_name() -> str:
    from config import settings
    return settings.openai_model
