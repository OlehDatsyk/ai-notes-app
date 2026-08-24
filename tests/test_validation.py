"""tests/test_validation.py - request validation edge cases."""


def test_note_title_too_long_rejected(client):
    res = client.post("/api/notes", json={"title": "x" * 501, "content": "y"})
    assert res.status_code == 422


def test_note_invalid_content_format_rejected(client):
    res = client.post(
        "/api/notes", json={"title": "T", "content": "c", "content_format": "pdf"}
    )
    assert res.status_code == 422


def test_folder_name_required(client):
    res = client.post("/api/folders", json={})
    assert res.status_code == 422


def test_search_page_size_bounds(client):
    res = client.get("/api/search", params={"page_size": 500})
    assert res.status_code == 422


def test_ai_request_requires_text(client):
    res = client.post("/api/ai/generate", json={"action": "summarize", "text": ""})
    assert res.status_code == 422
