"""tests/test_search.py - full-text search, filtering, sorting, pagination."""


def _make_note(client, title, content, tag_names=None, folder_id=None):
    return client.post(
        "/api/notes",
        json={
            "title": title,
            "content": content,
            "tag_names": tag_names or [],
            "folder_id": folder_id,
        },
    ).json()


def test_search_by_title(client):
    _make_note(client, "Grocery List", "milk, eggs, bread")
    _make_note(client, "Meeting Notes", "discuss roadmap")

    res = client.get("/api/search", params={"q": "grocery"})
    assert res.status_code == 200
    data = res.json()
    assert data["total"] == 1
    assert data["items"][0]["title"] == "Grocery List"


def test_search_by_content(client):
    _make_note(client, "Note A", "the quick brown fox")
    _make_note(client, "Note B", "lorem ipsum dolor")

    res = client.get("/api/search", params={"q": "fox"})
    assert res.json()["total"] == 1


def test_search_by_tag(client):
    _make_note(client, "Tagged note", "content here", tag_names=["important"])
    _make_note(client, "Untagged note", "other content")

    res = client.get("/api/search", params={"tags": ["important"]})
    data = res.json()
    assert data["total"] == 1
    assert data["items"][0]["title"] == "Tagged note"


def test_search_by_folder(client):
    folder = client.post("/api/folders", json={"name": "Ideas"}).json()
    _make_note(client, "In folder", "x", folder_id=folder["id"])
    _make_note(client, "No folder", "y")

    res = client.get("/api/search", params={"folder_id": folder["id"]})
    assert res.json()["total"] == 1


def test_search_pagination(client):
    for i in range(5):
        _make_note(client, f"Note {i}", "content")

    res = client.get("/api/search", params={"page": 1, "page_size": 2})
    data = res.json()
    assert len(data["items"]) == 2
    assert data["total"] == 5
    assert data["total_pages"] == 3


def test_search_sorting(client):
    _make_note(client, "Alpha", "x")
    _make_note(client, "Zeta", "y")

    res = client.get("/api/search", params={"sort_by": "title", "sort_order": "asc"})
    titles = [item["title"] for item in res.json()["items"]]
    assert titles == sorted(titles)
