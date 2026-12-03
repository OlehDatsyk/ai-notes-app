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


@pytest.mark.parametrize("path, page_script", [("/", "app.js"), ("/editor", "editor.js")])
def test_shared_helpers_load_before_page_script(client, path, page_script):
    # search.js defines API, Toast and debounce for the page scripts. The
    # editor page once left it out and crashed on load ("debounce is not
    # defined"), so nothing on the page worked.
    html = client.get(path).text
    helpers = html.find("/static/js/search.js")
    page = html.find(f"/static/js/{page_script}")
    assert helpers != -1 and page != -1
    assert helpers < page


def test_hidden_attribute_always_wins_in_css(client):
    # .modal-backdrop sets display:flex, which overrode the hidden attribute,
    # so the "New folder" dialog showed on every page load.
    css = client.get("/static/css/style.css").text
    assert "[hidden] { display: none !important; }" in css


def test_pages_credit_the_author(client):
    assert "Made by" in client.get("/").text
    assert "Oleh Datsyk" in client.get("/settings").text
