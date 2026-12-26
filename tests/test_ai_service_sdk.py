"""
tests/test_ai_service_sdk.py
============================
The AI service through the real OpenAI SDK, with HTTP served by an httpx
mock transport. The endpoint tests run without an API key, so these are the
tests that notice when the pinned SDK and the Responses API calls disagree.
"""
import asyncio
import json

import httpx
import pytest
from openai import OpenAI

from services import ai_service


def _response(output):
    return {
        "id": "resp_1",
        "object": "response",
        "created_at": 0,
        "status": "completed",
        "model": "gpt-4o-mini",
        "output": output,
        "parallel_tool_calls": True,
        "tool_choice": "auto",
        "tools": [],
    }


def _message(text):
    return {
        "type": "message",
        "id": "msg_1",
        "status": "completed",
        "role": "assistant",
        "content": [{"type": "output_text", "text": text, "annotations": []}],
    }


def _sse(text):
    final = _response([_message(text)])
    events = [
        {"type": "response.created", "response": dict(final, status="in_progress", output=[])},
        {"type": "response.output_item.added", "output_index": 0,
         "item": dict(_message(""), status="in_progress", content=[])},
        {"type": "response.content_part.added", "item_id": "msg_1", "output_index": 0,
         "content_index": 0, "part": {"type": "output_text", "text": "", "annotations": []}},
        {"type": "response.output_text.delta", "item_id": "msg_1", "output_index": 0,
         "content_index": 0, "delta": text[:4], "logprobs": []},
        {"type": "response.output_text.delta", "item_id": "msg_1", "output_index": 0,
         "content_index": 0, "delta": text[4:], "logprobs": []},
        {"type": "response.output_text.done", "item_id": "msg_1", "output_index": 0,
         "content_index": 0, "text": text, "logprobs": []},
        {"type": "response.content_part.done", "item_id": "msg_1", "output_index": 0,
         "content_index": 0, "part": {"type": "output_text", "text": text, "annotations": []}},
        {"type": "response.output_item.done", "output_index": 0, "item": _message(text)},
        {"type": "response.completed", "response": final},
    ]
    return "".join(
        f"event: {e['type']}\ndata: {json.dumps(dict(e, sequence_number=i))}\n\n"
        for i, e in enumerate(events)
    ).encode()


@pytest.fixture()
def use_sdk(monkeypatch):
    """Point the service at a real SDK client whose HTTP is `handler`."""

    def install(handler):
        monkeypatch.setattr(ai_service.settings, "openai_api_key", "sk-test")
        monkeypatch.setattr(ai_service, "_client", OpenAI(
            api_key="sk-test",
            http_client=httpx.Client(transport=httpx.MockTransport(handler)),
            max_retries=0,
        ))

    return install


def test_free_text_action(use_sdk):
    requests = []

    def handler(request):
        requests.append(request)
        return httpx.Response(200, json=_response([_message("A short summary.")]))

    use_sdk(handler)
    text, data = ai_service.run_ai_action("summarize", "Long note text.")

    assert (text, data) == ("A short summary.", None)
    assert requests[0].url.path == "/v1/responses"
    assert json.loads(requests[0].content)["tools"][0]["name"] == "get_word_count"


def test_function_call_round_trip(use_sdk):
    """The model asks for get_word_count; the call and its output go back in the next request."""
    bodies = []

    def handler(request):
        body = json.loads(request.content)
        bodies.append(body)
        if len(bodies) == 1:
            return httpx.Response(200, json=_response([{
                "type": "function_call", "id": "fc_1", "call_id": "call_1",
                "name": "get_word_count", "arguments": '{"text": "one two three"}',
                "status": "completed",
            }]))
        return httpx.Response(200, json=_response([_message("Three words, summarized.")]))

    use_sdk(handler)
    text, _ = ai_service.run_ai_action("summarize", "one two three")

    assert text == "Three words, summarized."
    sent = bodies[1]["input"]
    assert sent[1]["type"] == "function_call" and sent[1]["call_id"] == "call_1"
    assert sent[2]["type"] == "function_call_output" and sent[2]["call_id"] == "call_1"
    assert json.loads(sent[2]["output"]) == ai_service.get_word_count("one two three")


def test_structured_action_sends_json_schema(use_sdk):
    bodies = []

    def handler(request):
        bodies.append(json.loads(request.content))
        return httpx.Response(200, json=_response([_message('{"cards": []}')]))

    use_sdk(handler)
    text, data = ai_service.run_ai_action("flashcards", "Photosynthesis makes sugar.")

    assert (text, data) == (None, {"cards": []})
    fmt = bodies[0]["text"]["format"]
    assert fmt["type"] == "json_schema" and fmt["strict"] is True
    assert fmt["name"] == ai_service.JSON_SCHEMAS["flashcards"]["name"]


def test_stream_action_yields_deltas(use_sdk):
    def handler(request):
        assert json.loads(request.content)["stream"] is True
        return httpx.Response(200, content=_sse("Streamed text"),
                              headers={"content-type": "text/event-stream"})

    use_sdk(handler)

    async def collect():
        return [chunk async for chunk in ai_service.stream_ai_action("summarize", "Note")]

    assert asyncio.run(collect()) == ["Stre", "amed text"]
