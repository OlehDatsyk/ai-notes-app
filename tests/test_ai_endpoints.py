"""
tests/test_ai_endpoints.py
============================
AI endpoint tests. Since no OPENAI_API_KEY is configured in the test
environment, these verify the *contract* (validation, 503-when-unconfigured
behavior) rather than making real calls to OpenAI.
"""


def test_ai_generate_without_api_key_returns_503(client):
    res = client.post("/api/ai/generate", json={"action": "summarize", "text": "Some note content to summarize."})
    assert res.status_code == 503
    assert "OPENAI_API_KEY" in res.json()["detail"]


def test_ai_translate_requires_target_language(client):
    res = client.post("/api/ai/generate", json={"action": "translate", "text": "Hello there"})
    assert res.status_code == 422


def test_ai_stream_structured_action_rejected(client):
    res = client.post("/api/ai/stream", json={"action": "flashcards", "text": "Some content"})
    assert res.status_code == 422
