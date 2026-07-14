"""
routers/health.py
==================
Simple health-check endpoint for uptime monitors, load balancers, and
local sanity checks.
"""
from fastapi import APIRouter

from config import settings
from schemas import HealthStatus
from services.database_service import check_connection

router = APIRouter(prefix="/api/health", tags=["Health"])

APP_VERSION = "1.0.0"


@router.get("", response_model=HealthStatus, summary="Check API and database health")
def health_check() -> HealthStatus:
    db_ok = check_connection()
    status_value = "ok" if db_ok else "degraded"
    return HealthStatus(
        status=status_value,
        database=db_ok,
        ai_configured=settings.ai_enabled,
        version=APP_VERSION,
        environment=settings.app_env,
    )
