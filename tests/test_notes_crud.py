"""
tests/test_notes_crud.py
=========================
Tests for note CRUD operations via the REST API.
"""


def test_create_note(client):
    res = client.post("/api/notes", json={"title": "My First Note", "content": "Hello world"})
    assert res.status_code == 201
    data = res.json()
    assert data["title"] == "My First Note"
    assert data["content"] == "Hello world"
    assert data["word_count"] == 2
    assert data["status"] == "active"


def test_create_note_defaults_title(client):
    res = client.post("/api/notes", json={"content": "no title provided"})
    assert res.status_code == 201
    assert res.json()["title"] == "Untitled Note"


def test_get_note(client):
    created = client.post("/api/notes", json={"title": "Readable", "content": "abc"}).json()
    res = client.get(f"/api/notes/{created['id']}")
    assert res.status_code == 200
    assert res.json()["title"] == "Readable"


def test_get_note_not_found(client):
    res = client.get("/api/notes/does-not-exist")
    assert res.status_code == 404


def test_update_note(client):
    created = client.post("/api/notes", json={"title": "Old", "content": "old content"}).json()
    res = client.put(f"/api/notes/{created['id']}", json={"title": "New title", "content": "new content"})
    assert res.status_code == 200
    data = res.json()
    assert data["title"] == "New title"
    assert data["content"] == "new content"
    assert data["word_count"] == 2


def test_update_note_tags(client):
    created = client.post("/api/notes", json={"title": "Tagged", "content": "x"}).json()
    res = client.put(f"/api/notes/{created['id']}", json={"tag_names": ["work", "urgent"]})
    assert res.status_code == 200
    tag_names = sorted(t["name"] for t in res.json()["tags"])
    assert tag_names == ["urgent", "work"]


def test_soft_delete_and_restore(client):
    created = client.post("/api/notes", json={"title": "Trashable", "content": "x"}).json()
    del_res = client.delete(f"/api/notes/{created['id']}")
    assert del_res.status_code == 204

    trashed = client.get("/api/notes/trash").json()
    assert any(n["id"] == created["id"] for n in trashed)

    restore_res = client.post(f"/api/notes/{created['id']}/restore")
    assert restore_res.status_code == 200
    assert restore_res.json()["status"] == "active"


def test_permanent_delete(client):
    created = client.post("/api/notes", json={"title": "Gone forever", "content": "x"}).json()
    res = client.delete(f"/api/notes/{created['id']}/permanent")
    assert res.status_code == 204
    assert client.get(f"/api/notes/{created['id']}").status_code == 404


def test_duplicate_note(client):
    created = client.post("/api/notes", json={"title": "Original", "content": "clone me"}).json()
    res = client.post(f"/api/notes/{created['id']}/duplicate")
    assert res.status_code == 201
    data = res.json()
    assert data["title"] == "Original (Copy)"
    assert data["content"] == "clone me"
    assert data["id"] != created["id"]


def test_archive_note(client):
    created = client.post("/api/notes", json={"title": "Archive me", "content": "x"}).json()
    res = client.post(f"/api/notes/{created['id']}/archive")
    assert res.status_code == 200
    assert res.json()["status"] == "archived"
    archived = client.get("/api/notes/archived").json()
    assert any(n["id"] == created["id"] for n in archived)


def test_favorite_toggle(client):
    created = client.post("/api/notes", json={"title": "Fav me", "content": "x"}).json()
    res1 = client.post(f"/api/notes/{created['id']}/favorite")
    assert res1.json()["is_favorite"] is True
    res2 = client.post(f"/api/notes/{created['id']}/favorite")
    assert res2.json()["is_favorite"] is False


def test_note_history_created_on_edit(client):
    created = client.post("/api/notes", json={"title": "History", "content": "v1"}).json()
    client.put(f"/api/notes/{created['id']}", json={"content": "v2"})
    history = client.get(f"/api/notes/{created['id']}/history").json()
    assert len(history) >= 2
    assert history[0]["content_snapshot"] == "v2"
