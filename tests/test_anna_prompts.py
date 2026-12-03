"""
tests/test_anna_prompts.py
==========================
Guards the single-source-of-truth rule for AI prompts: the Anna App bundle
(`anna-app/bundle/prompts.json`) must match `services/ai_service.py`, and the
new multi-note actions must be accepted by the web API.
"""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))

import export_anna_prompts  # noqa: E402


def test_anna_prompts_file_is_up_to_date():
    path = export_anna_prompts.OUTPUT_PATH
    assert path.exists(), "Run: python scripts/export_anna_prompts.py"
    assert path.read_text(encoding="utf-8") == export_anna_prompts.render(), (
        "anna-app/bundle/prompts.json is out of date. Run: python scripts/export_anna_prompts.py"
    )


def test_anna_prompt_schemas_are_strict_objects():
    data = json.loads(export_anna_prompts.render())
    for action, spec in data["actions"].items():
        schema = spec["schema"]
        assert schema["type"] == "object", action
        assert schema["additionalProperties"] is False, action
        assert set(schema["required"]) == set(schema["properties"]), action
        assert spec["instructions"].strip(), action
        _assert_nested_objects_strict(schema, action)


def _assert_nested_objects_strict(schema, where):
    """OpenAI strict mode needs every nested object closed and fully required."""
    if schema.get("type") == "object":
        assert schema.get("additionalProperties") is False, where
        assert set(schema.get("required", [])) == set(schema.get("properties", {})), where
        for key, sub in schema.get("properties", {}).items():
            _assert_nested_objects_strict(sub, f"{where}.{key}")
    if schema.get("type") == "array":
        _assert_nested_objects_strict(schema["items"], f"{where}[]")


def test_exports_all_anna_actions():
    data = json.loads(export_anna_prompts.render())
    assert set(data["actions"]) == {"notes_digest", "organize_notes", "study_pack", "translate_notes"}


def test_ai_generate_accepts_multi_note_actions(client):
    # No OPENAI_API_KEY in tests: a known action reaches the AI layer (503),
    # an unknown one would fail validation (422).
    for action in ("notes_digest", "organize_notes", "study_pack", "translate_notes"):
        res = client.post("/api/ai/generate", json={"action": action, "text": "N1: buy milk"})
        assert res.status_code == 503, (action, res.status_code)
