"""
tests/test_pages.py
===================
The server-rendered pages and static assets load. These pages were not
covered before, so a template-API change in Starlette could break the
whole web UI while every API test still passed.
"""
import pytest


@pytest.mark.parametrize("path", ["/", "/editor", "/editor/some-note-id", "/settings"])
def test_page_renders(client, path):
    response = client.get(path)
    assert response.status_code == 200
    assert response.headers["content-type"].startswith("text/html")
    assert "AI Notes" in response.text


def test_static_css_is_served(client):
    response = client.get("/static/css/style.css")
    assert response.status_code == 200
    assert "text/css" in response.headers["content-type"]


def test_debug_is_off_unless_explicitly_enabled(monkeypatch):
    # Starlette shows full tracebacks to visitors when debug is on, so a
    # deployment that forgets to set DEBUG must get the safe default.
    from config import Settings

    monkeypatch.delenv("DEBUG", raising=False)
    assert Settings(_env_file=None).debug is False
