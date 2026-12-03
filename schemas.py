"""
schemas.py
==========
Pydantic v2 schemas used for request validation and response serialization.

Naming convention:
    XCreate  - payload accepted when creating X
    XUpdate  - payload accepted when partially updating X (all fields optional)
    XRead    - representation returned to clients
"""
from datetime import datetime
from enum import Enum
from typing import Literal, Optional

from pydantic import BaseModel, ConfigDict, Field, field_validator


# ---------------------------------------------------------------------------
# Shared / Enums
# ---------------------------------------------------------------------------
class NoteStatus(str, Enum):
    ACTIVE = "active"
    ARCHIVED = "archived"
    DELETED = "deleted"


class SortField(str, Enum):
    UPDATED_AT = "updated_at"
    CREATED_AT = "created_at"
    TITLE = "title"


class SortOrder(str, Enum):
    ASC = "asc"
    DESC = "desc"


# ---------------------------------------------------------------------------
# Tag
# ---------------------------------------------------------------------------
# Colours are written into style attributes in the UI, so new values must be
# plain hex colours. Read models stay lenient so older rows still load.
HEX_COLOR = r"^#[0-9a-fA-F]{3,8}$"


class TagBase(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    color: str = Field(default="#8b5cf6", max_length=20)


class TagCreate(TagBase):
    color: str = Field(default="#8b5cf6", pattern=HEX_COLOR)


class TagRead(TagBase):
    model_config = ConfigDict(from_attributes=True)
    id: str
    created_at: datetime


# ---------------------------------------------------------------------------
# Folder
# ---------------------------------------------------------------------------
class FolderBase(BaseModel):
    name: str = Field(min_length=1, max_length=255)
    color: str = Field(default="#6366f1", max_length=20)
    icon: str = Field(default="folder", max_length=50)
    position: int = 0


class FolderCreate(FolderBase):
    color: str = Field(default="#6366f1", pattern=HEX_COLOR)


class FolderUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=1, max_length=255)
    color: Optional[str] = Field(default=None, pattern=HEX_COLOR)
    icon: Optional[str] = Field(default=None, max_length=50)
    position: Optional[int] = None


class FolderRead(FolderBase):
    model_config = ConfigDict(from_attributes=True)
    id: str
    created_at: datetime
    updated_at: datetime
    note_count: int = 0


# ---------------------------------------------------------------------------
# History
# ---------------------------------------------------------------------------
class HistoryRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    note_id: str
    title_snapshot: str
    content_snapshot: str
    change_type: str
    change_summary: Optional[str] = None
    created_at: datetime


# ---------------------------------------------------------------------------
# Favorite
# ---------------------------------------------------------------------------
class FavoriteRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    note_id: str
    favorited_at: datetime


# ---------------------------------------------------------------------------
# Note
# ---------------------------------------------------------------------------
class NoteBase(BaseModel):
    title: str = Field(default="Untitled Note", max_length=500)
    content: str = Field(default="")
    content_format: Literal["markdown", "plain", "html"] = "markdown"
    folder_id: Optional[str] = None


class NoteCreate(NoteBase):
    tag_names: list[str] = Field(default_factory=list)

    @field_validator("title")
    @classmethod
    def title_not_blank(cls, v: str) -> str:
        return v.strip() or "Untitled Note"


class NoteUpdate(BaseModel):
    title: Optional[str] = Field(default=None, max_length=500)
    content: Optional[str] = None
    content_format: Optional[Literal["markdown", "plain", "html"]] = None
    folder_id: Optional[str] = None
    is_pinned: Optional[bool] = None
    tag_names: Optional[list[str]] = None


class NoteRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    title: str
    content: str
    content_format: str
    status: NoteStatus
    is_pinned: bool
    folder_id: Optional[str] = None
    word_count: int
    char_count: int
    created_at: datetime
    updated_at: datetime
    archived_at: Optional[datetime] = None
    deleted_at: Optional[datetime] = None
    tags: list[TagRead] = Field(default_factory=list)
    is_favorite: bool = False


class NoteListItem(BaseModel):
    """A lighter-weight representation used in list views for performance."""
    model_config = ConfigDict(from_attributes=True)
    id: str
    title: str
    status: NoteStatus
    is_pinned: bool
    folder_id: Optional[str] = None
    word_count: int
    updated_at: datetime
    tags: list[TagRead] = Field(default_factory=list)
    is_favorite: bool = False
    preview: str = ""


class PaginatedNotes(BaseModel):
    items: list[NoteListItem]
    total: int
    page: int
    page_size: int
    total_pages: int


# ---------------------------------------------------------------------------
# Search
# ---------------------------------------------------------------------------
class SearchQuery(BaseModel):
    q: Optional[str] = None
    folder_id: Optional[str] = None
    tag_names: Optional[list[str]] = None
    status: Optional[NoteStatus] = None
    is_favorite: Optional[bool] = None
    sort_by: SortField = SortField.UPDATED_AT
    sort_order: SortOrder = SortOrder.DESC
    page: int = Field(default=1, ge=1)
    page_size: int = Field(default=20, ge=1, le=100)


# ---------------------------------------------------------------------------
# AI
# ---------------------------------------------------------------------------
class AIAction(str, Enum):
    SUMMARIZE = "summarize"
    IMPROVE_WRITING = "improve_writing"
    FIX_GRAMMAR = "fix_grammar"
    REWRITE = "rewrite"
    EXPAND = "expand"
    SHORTEN = "shorten"
    TRANSLATE = "translate"
    ACTION_ITEMS = "action_items"
    KEY_POINTS = "key_points"
    MEETING_NOTES = "meeting_notes"
    STUDY_NOTES = "study_notes"
    FLASHCARDS = "flashcards"
    QUIZ = "quiz"
    # Multi-note workflow actions (shared with the Anna App)
    NOTES_DIGEST = "notes_digest"
    ORGANIZE_NOTES = "organize_notes"
    STUDY_PACK = "study_pack"
    TRANSLATE_NOTES = "translate_notes"


class AIRequest(BaseModel):
    text: str = Field(min_length=1, max_length=50_000)
    action: AIAction
    target_language: Optional[str] = Field(default=None, description="Required for 'translate' action")
    tone: Optional[str] = Field(default=None, description="Optional tone hint, e.g. 'formal', 'casual'")
    note_id: Optional[str] = Field(default=None, description="If provided, result is saved to note history")
    stream: bool = False


class AIResponse(BaseModel):
    action: AIAction
    result_text: Optional[str] = None
    result_json: Optional[dict] = None
    model: str
    note_id: Optional[str] = None


class FlashcardItem(BaseModel):
    question: str
    answer: str


class FlashcardSet(BaseModel):
    flashcards: list[FlashcardItem]


class QuizQuestion(BaseModel):
    question: str
    options: list[str]
    correct_answer: str
    explanation: str


class Quiz(BaseModel):
    questions: list[QuizQuestion]


class ActionItem(BaseModel):
    task: str
    owner: Optional[str] = None
    due_date: Optional[str] = None
    priority: Literal["low", "medium", "high"] = "medium"


class ActionItemList(BaseModel):
    action_items: list[ActionItem]


class KeyPointList(BaseModel):
    key_points: list[str]


class MeetingNotes(BaseModel):
    summary: str
    attendees: list[str] = Field(default_factory=list)
    decisions: list[str] = Field(default_factory=list)
    action_items: list[ActionItem] = Field(default_factory=list)


# ---------------------------------------------------------------------------
# Health
# ---------------------------------------------------------------------------
class HealthStatus(BaseModel):
    status: Literal["ok", "degraded", "down"]
    database: bool
    ai_configured: bool
    version: str
    environment: str
