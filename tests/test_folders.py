"""tests/test_folders.py - Folder CRUD and folder/note relationships."""


def test_create_and_list_folders(client):
    res = client.post("/api/folders", json={"name": "Work"})
    assert res.status_code == 201
    assert res.json()["name"] == "Work"

    res = client.get("/api/folders")
    assert res.status_code == 200
    assert len(res.json()) == 1


def test_duplicate_folder_name_rejected(client):
    client.post("/api/folders", json={"name": "Personal"})
    res = client.post("/api/folders", json={"name": "Personal"})
    assert res.status_code == 409


def test_folder_note_count(client):
    folder = client.post("/api/folders", json={"name": "Projects"}).json()
    client.post(
        "/api/notes", json={"title": "N1", "content": "x", "folder_id": folder["id"]}
    )
    client.post(
        "/api/notes", json={"title": "N2", "content": "y", "folder_id": folder["id"]}
    )

    res = client.get(f"/api/folders/{folder['id']}")
    assert res.json()["note_count"] == 2


def test_delete_folder_sets_notes_folder_null(client):
    folder = client.post("/api/folders", json={"name": "Temp"}).json()
    note = client.post(
        "/api/notes", json={"title": "N1", "content": "x", "folder_id": folder["id"]}
    ).json()

    res = client.delete(f"/api/folders/{folder['id']}")
    assert res.status_code == 204

    updated_note = client.get(f"/api/notes/{note['id']}").json()
    assert updated_note["folder_id"] is None


def test_create_note_with_invalid_folder_id(client):
    res = client.post(
        "/api/notes", json={"title": "Bad folder", "content": "x", "folder_id": "nope"}
    )
    assert res.status_code == 404
