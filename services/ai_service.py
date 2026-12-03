"""
services/ai_service.py
=======================
AI integration layer built on the OpenAI **Responses API**
(`client.responses.create`) - the current recommended API for new
integrations, superseding the older Chat Completions API.

This module demonstrates every AI capability requested in the project brief:

  - System prompts (via the `instructions` parameter, per-action)
  - Structured / JSON output (via `text.format={"type": "json_schema", ...}`)
  - Streaming responses (via `client.responses.stream(...)`)
  - Function calling / tool use (a `get_word_count` tool the model can call)
  - Prompt engineering (explicit constraints, tone control, few-shot hints)

All OpenAI calls are isolated here so routers/services never talk to the
OpenAI SDK directly - this keeps the integration swappable and testable.
"""
import json
from typing import AsyncGenerator, Optional

from openai import OpenAI

from config import settings
from logging_config import ai_logger

# ---------------------------------------------------------------------------
# Client
# ---------------------------------------------------------------------------
_client: Optional[OpenAI] = None


def get_client() -> OpenAI:
    global _client
    if _client is None:
        _client = OpenAI(api_key=settings.openai_api_key)
    return _client


class AIServiceError(Exception):
    """Raised when the AI provider fails or is not configured."""


# ---------------------------------------------------------------------------
# System / instruction prompts - one per action, written with explicit
# constraints. This is the "prompt engineering" surface of the app.
# ---------------------------------------------------------------------------
SYSTEM_PROMPTS: dict[str, str] = {
    "summarize": (
        "You are a precise summarization assistant embedded in a notes app. "
        "Summarize the user's note in 2-4 sentences, preserving key facts, "
        "names, and numbers. Do not add opinions or information not present "
        "in the source text. Output plain prose, no headers."
    ),
    "improve_writing": (
        "You are a professional writing editor. Improve clarity, flow, and "
        "word choice in the user's text while strictly preserving its "
        "original meaning, facts, and structure. Do not add or remove "
        "substantive content. Return only the improved text."
    ),
    "fix_grammar": (
        "You are a meticulous proofreader. Correct spelling, grammar, and "
        "punctuation errors in the user's text. Make the minimum number of "
        "changes necessary. Do not alter style, tone, or meaning. Return "
        "only the corrected text."
    ),
    "rewrite": (
        "You are a skilled rewriting assistant. Rewrite the user's text so "
        "it reads naturally in a different phrasing while keeping the same "
        "meaning and approximate length. Return only the rewritten text."
    ),
    "expand": (
        "You are a writing assistant that elaborates on notes. Expand the "
        "user's text with relevant supporting detail, examples, or context, "
        "roughly doubling its length. Stay strictly on-topic. Return only "
        "the expanded text."
    ),
    "shorten": (
        "You are a concision editor. Shorten the user's text by roughly "
        "half while preserving every essential fact. Return only the "
        "shortened text."
    ),
    "translate": (
        "You are a professional translator. Translate the user's text into "
        "the requested target language, preserving tone, formatting, and "
        "meaning as closely as possible. Return only the translated text."
    ),
}

STRUCTURED_SYSTEM_PROMPTS: dict[str, str] = {
    "action_items": (
        "Extract concrete, actionable tasks from the user's note. For each "
        "task infer an owner and due date ONLY if explicitly stated in the "
        "text (otherwise leave them null), and assign a priority of low, "
        "medium, or high based on urgency language. Respond ONLY with JSON "
        "matching the provided schema."
    ),
    "key_points": (
        "Extract the key points from the user's note as a list of short, "
        "self-contained bullet statements (max 12 words each). Respond ONLY "
        "with JSON matching the provided schema."
    ),
    "meeting_notes": (
        "Convert the user's raw meeting text into structured meeting notes: "
        "a short summary, the list of attendees mentioned, key decisions "
        "made, and action items (with owner/due date only if stated, and a "
        "priority). Respond ONLY with JSON matching the provided schema."
    ),
    "study_notes": (
        "Convert the user's note into a concise, well-organized set of key "
        "points suitable for studying, one idea per bullet. Respond ONLY "
        "with JSON matching the provided schema."
    ),
    "flashcards": (
        "Generate question/answer flashcards from the user's note, covering "
        "its most important facts and concepts. Produce between 4 and 10 "
        "flashcards. Respond ONLY with JSON matching the provided schema."
    ),
    "quiz": (
        "Generate a multiple-choice quiz (4-6 questions) testing "
        "understanding of the user's note. Each question needs exactly 4 "
        "options, one correct answer (must exactly match one option), and a "
        "one-sentence explanation. Respond ONLY with JSON matching the "
        "provided schema."
    ),
    # ---- Multi-note workflow (also used by the Anna App, see
    # scripts/export_anna_prompts.py). The input contains one or more notes,
    # each labelled with a reference such as N1, N2, ...
    "notes_digest": (
        "You are a precise summarization assistant embedded in a notes app. "
        "The user selected one or more notes, each labelled with a reference "
        "such as N1. Write one combined summary (3-6 sentences) covering all "
        "selected notes, preserving key facts, names, and numbers; then list "
        "the most important key points (max 8, each max 15 words); then "
        "extract concrete action items with owner and due date ONLY if "
        "explicitly stated (otherwise null) and a priority of low, medium, or "
        "high. Do not add information that is not in the notes. Write in the "
        "same language as the notes. Respond ONLY with JSON matching the "
        "provided schema."
    ),
    "organize_notes": (
        "You are an organisation assistant embedded in a notes app. The user "
        "selected one or more notes, each labelled with a reference such as "
        "N1, and may list their existing folders and tags. For EVERY note, "
        "suggest a clear, specific title (max 80 characters), one folder name "
        "(prefer an existing folder when it fits, otherwise propose a short "
        "new one), and 1-5 short lowercase tags (prefer existing tags when "
        "they fit). Give a one-sentence reason for each suggestion. Keep a "
        "note's current title if it is already clear. Then give one short "
        "overall tip about how these notes could be organised together. Use "
        "only the note references given in the input. Write in the same "
        "language as the notes. Respond ONLY with JSON matching the provided "
        "schema."
    ),
    "study_pack": (
        "You are a study assistant embedded in a notes app. The user selected "
        "one or more notes, each labelled with a reference such as N1. Create "
        "study materials that cover ALL selected notes: 5-12 concise key "
        "points for revision (one idea each, max 20 words); 4-12 "
        "question/answer flashcards covering the most important facts and "
        "concepts; and a multiple-choice quiz of 3-6 questions, each with "
        "exactly 4 options, one correct answer that exactly matches one of "
        "the options, and a one-sentence explanation. Use only information "
        "that is in the notes. Write in the same language as the notes. "
        "Respond ONLY with JSON matching the provided schema."
    ),
    "translate_notes": (
        "You are a professional translator embedded in a notes app. The user "
        "selected one or more notes, each labelled with a reference such as "
        "N1, and gave a target language. Translate EVERY note's title and "
        "content into the target language, preserving meaning, tone, names, "
        "numbers and Markdown formatting (headings, lists, links). Do not "
        "summarise, shorten, omit or add anything. If a note is already in "
        "the target language, return it unchanged. Use only the note "
        "references given in the input. Respond ONLY with JSON matching the "
        "provided schema."
    ),
}

# JSON Schemas for structured output actions (used with text.format).
JSON_SCHEMAS: dict[str, dict] = {
    "notes_digest": {
        "name": "notes_digest",
        "schema": {
            "type": "object",
            "properties": {
                "summary": {"type": "string"},
                "key_points": {"type": "array", "items": {"type": "string"}},
                "action_items": {
                    "type": "array",
                    "items": {
                        "type": "object",
                        "properties": {
                            "task": {"type": "string"},
                            "owner": {"type": ["string", "null"]},
                            "due_date": {"type": ["string", "null"]},
                            "priority": {"type": "string", "enum": ["low", "medium", "high"]},
                        },
                        "required": ["task", "owner", "due_date", "priority"],
                        "additionalProperties": False,
                    },
                },
            },
            "required": ["summary", "key_points", "action_items"],
            "additionalProperties": False,
        },
    },
    "organize_notes": {
        "name": "organisation_suggestions",
        "schema": {
            "type": "object",
            "properties": {
                "suggestions": {
                    "type": "array",
                    "items": {
                        "type": "object",
                        "properties": {
                            "note_ref": {"type": "string"},
                            "suggested_title": {"type": "string"},
                            "suggested_folder": {"type": "string"},
                            "suggested_tags": {"type": "array", "items": {"type": "string"}},
                            "reason": {"type": "string"},
                        },
                        "required": ["note_ref", "suggested_title", "suggested_folder", "suggested_tags", "reason"],
                        "additionalProperties": False,
                    },
                },
                "overall_tip": {"type": "string"},
            },
            "required": ["suggestions", "overall_tip"],
            "additionalProperties": False,
        },
    },
    "action_items": {
        "name": "action_item_list",
        "schema": {
            "type": "object",
            "properties": {
                "action_items": {
                    "type": "array",
                    "items": {
                        "type": "object",
                        "properties": {
                            "task": {"type": "string"},
                            "owner": {"type": ["string", "null"]},
                            "due_date": {"type": ["string", "null"]},
                            "priority": {"type": "string", "enum": ["low", "medium", "high"]},
                        },
                        "required": ["task", "owner", "due_date", "priority"],
                        "additionalProperties": False,
                    },
                }
            },
            "required": ["action_items"],
            "additionalProperties": False,
        },
    },
    "key_points": {
        "name": "key_point_list",
        "schema": {
            "type": "object",
            "properties": {"key_points": {"type": "array", "items": {"type": "string"}}},
            "required": ["key_points"],
            "additionalProperties": False,
        },
    },
    "meeting_notes": {
        "name": "meeting_notes",
        "schema": {
            "type": "object",
            "properties": {
                "summary": {"type": "string"},
                "attendees": {"type": "array", "items": {"type": "string"}},
                "decisions": {"type": "array", "items": {"type": "string"}},
                "action_items": {
                    "type": "array",
                    "items": {
                        "type": "object",
                        "properties": {
                            "task": {"type": "string"},
                            "owner": {"type": ["string", "null"]},
                            "due_date": {"type": ["string", "null"]},
                            "priority": {"type": "string", "enum": ["low", "medium", "high"]},
                        },
                        "required": ["task", "owner", "due_date", "priority"],
                        "additionalProperties": False,
                    },
                },
            },
            "required": ["summary", "attendees", "decisions", "action_items"],
            "additionalProperties": False,
        },
    },
    "study_pack": {
        "name": "study_pack",
        "schema": {
            "type": "object",
            "properties": {
                "key_points": {"type": "array", "items": {"type": "string"}},
                "flashcards": {
                    "type": "array",
                    "items": {
                        "type": "object",
                        "properties": {
                            "question": {"type": "string"},
                            "answer": {"type": "string"},
                        },
                        "required": ["question", "answer"],
                        "additionalProperties": False,
                    },
                },
                "quiz": {
                    "type": "array",
                    "items": {
                        "type": "object",
                        "properties": {
                            "question": {"type": "string"},
                            "options": {"type": "array", "items": {"type": "string"}},
                            "correct_answer": {"type": "string"},
                            "explanation": {"type": "string"},
                        },
                        "required": ["question", "options", "correct_answer", "explanation"],
                        "additionalProperties": False,
                    },
                },
            },
            "required": ["key_points", "flashcards", "quiz"],
            "additionalProperties": False,
        },
    },
    "translate_notes": {
        "name": "note_translations",
        "schema": {
            "type": "object",
            "properties": {
                "translations": {
                    "type": "array",
                    "items": {
                        "type": "object",
                        "properties": {
                            "note_ref": {"type": "string"},
                            "title": {"type": "string"},
                            "content": {"type": "string"},
                        },
                        "required": ["note_ref", "title", "content"],
                        "additionalProperties": False,
                    },
                }
            },
            "required": ["translations"],
            "additionalProperties": False,
        },
    },
    "study_notes": {
        "name": "key_point_list",
        "schema": {
            "type": "object",
            "properties": {"key_points": {"type": "array", "items": {"type": "string"}}},
            "required": ["key_points"],
            "additionalProperties": False,
        },
    },
    "flashcards": {
        "name": "flashcard_set",
        "schema": {
            "type": "object",
            "properties": {
                "flashcards": {
                    "type": "array",
                    "items": {
                        "type": "object",
                        "properties": {
                            "question": {"type": "string"},
                            "answer": {"type": "string"},
                        },
                        "required": ["question", "answer"],
                        "additionalProperties": False,
                    },
                }
            },
            "required": ["flashcards"],
            "additionalProperties": False,
        },
    },
    "quiz": {
        "name": "quiz",
        "schema": {
            "type": "object",
            "properties": {
                "questions": {
                    "type": "array",
                    "items": {
                        "type": "object",
                        "properties": {
                            "question": {"type": "string"},
                            "options": {"type": "array", "items": {"type": "string"}},
                            "correct_answer": {"type": "string"},
                            "explanation": {"type": "string"},
                        },
                        "required": ["question", "options", "correct_answer", "explanation"],
                        "additionalProperties": False,
                    },
                }
            },
            "required": ["questions"],
            "additionalProperties": False,
        },
    },
}

STRUCTURED_ACTIONS = set(STRUCTURED_SYSTEM_PROMPTS.keys())

# ---------------------------------------------------------------------------
# Function calling: a simple tool the model can invoke mid-response to
# ground its output in a deterministic calculation rather than guessing.
# Responses API tool definitions are flat (no nested "function" wrapper).
# ---------------------------------------------------------------------------
TOOLS = [
    {
        "type": "function",
        "name": "get_word_count",
        "description": "Return the exact word and character count of a given text. "
                        "Use this whenever you need an accurate count instead of estimating.",
        "parameters": {
            "type": "object",
            "properties": {"text": {"type": "string", "description": "The text to measure"}},
            "required": ["text"],
            "additionalProperties": False,
        },
    }
]


def get_word_count(text: str) -> dict:
    """Local implementation of the get_word_count tool."""
    return {"word_count": len(text.split()), "char_count": len(text)}


def _build_user_input(action: str, text: str, target_language: Optional[str], tone: Optional[str]) -> str:
    parts = [f'NOTE TEXT:\n"""\n{text}\n"""']
    if action in ("translate", "translate_notes"):
        parts.append(f"\nTarget language: {target_language or 'Spanish'}")
    if tone:
        parts.append(f"\nDesired tone: {tone}")
    return "\n".join(parts)


def run_ai_action(
    action: str, text: str, target_language: Optional[str] = None, tone: Optional[str] = None
) -> tuple[Optional[str], Optional[dict]]:
    """
    Execute a non-streaming AI action via the Responses API.

    Returns a (result_text, result_json) tuple - exactly one will be populated
    depending on whether the action produces structured output.
    """
    if not settings.ai_enabled:
        raise AIServiceError(
            "AI features are turned off on this server."  # the startup log tells the operator to set OPENAI_API_KEY
        )

    client = get_client()
    user_input = _build_user_input(action, text, target_language, tone)

    ai_logger.info("AI action requested: action=%s chars=%d", action, len(text))

    if action in STRUCTURED_ACTIONS:
        instructions = STRUCTURED_SYSTEM_PROMPTS[action]
        schema = JSON_SCHEMAS[action]
        response = client.responses.create(
            model=settings.openai_model,
            instructions=instructions,
            input=user_input,
            text={"format": {"type": "json_schema", "strict": True, **schema}},
            temperature=0.3,
        )
        ai_logger.info(
            "AI structured response received: action=%s tokens=%s",
            action, getattr(response.usage, "total_tokens", "n/a"),
        )
        return None, json.loads(response.output_text)

    # ---- Free-text actions, with function-calling demonstrated ----
    instructions = SYSTEM_PROMPTS[action]
    input_items: list = [{"role": "user", "content": user_input}]

    response = client.responses.create(
        model=settings.openai_model,
        instructions=instructions,
        input=input_items,
        tools=TOOLS,
        temperature=0.4,
    )

    # Handle a function-calling round-trip if the model requested one.
    function_calls = [item for item in response.output if item.type == "function_call"]
    if function_calls:
        input_items += response.output
        for call in function_calls:
            if call.name == "get_word_count":
                args = json.loads(call.arguments)
                result = get_word_count(args.get("text", text))
                input_items.append({
                    "type": "function_call_output",
                    "call_id": call.call_id,
                    "output": json.dumps(result),
                })
        response = client.responses.create(
            model=settings.openai_model,
            instructions=instructions,
            input=input_items,
            tools=TOOLS,
            temperature=0.4,
        )

    ai_logger.info(
        "AI free-text response received: action=%s tokens=%s",
        action, getattr(response.usage, "total_tokens", "n/a"),
    )
    return response.output_text, None


async def stream_ai_action(action: str, text: str, target_language: Optional[str] = None,
                            tone: Optional[str] = None) -> AsyncGenerator[str, None]:
    """
    Execute a streaming AI action via the Responses API, yielding text
    deltas as they arrive. Only supported for free-text (non-structured)
    actions - structured JSON output is returned whole, not streamed.
    """
    if not settings.ai_enabled:
        raise AIServiceError(
            "AI features are turned off on this server."  # the startup log tells the operator to set OPENAI_API_KEY
        )
    if action in STRUCTURED_ACTIONS:
        raise AIServiceError(f"Action '{action}' produces structured output and cannot be streamed as text.")

    client = get_client()
    instructions = SYSTEM_PROMPTS[action]
    user_input = _build_user_input(action, text, target_language, tone)

    ai_logger.info("AI streaming action requested: action=%s chars=%d", action, len(text))

    with client.responses.stream(
        model=settings.openai_model,
        instructions=instructions,
        input=user_input,
        temperature=0.4,
    ) as stream:
        for event in stream:
            if event.type == "response.output_text.delta":
                yield event.delta
        stream.get_final_response()
