"""tests/test_health.py — health check endpoint."""


def test_health_check(client):
    res = client.get("/api/health")
    assert res.status_code == 200
    data = res.json()
    assert data["status"] in ("ok", "degraded")
    assert "database" in data
    assert "ai_configured" in data
    assert data["ai_configured"] is False  # no API key set in test env
