"""
main.py
=======
FastAPI application entrypoint.

Wires together:
  - logging configuration
  - database initialization (dev convenience; production should use Alembic)
  - CORS middleware
  - request performance logging middleware
  - global exception handling
  - routers (notes, folders, search, ai, health)
  - Jinja2 templates for the server-rendered frontend shell
  - static file mounting
"""
import time
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request, status
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from fastapi.templating import Jinja2Templates

from config import settings
from database import init_db
from logging_config import configure_logging, error_logger, get_logger, perf_logger
from routers import ai, folders, health, notes, search

configure_logging()
logger = get_logger("app.main")

@asynccontextmanager
async def lifespan(_app: FastAPI):
    on_startup()
    yield


app = FastAPI(
    lifespan=lifespan,
    title=settings.app_name,
    description="A modern AI-powered notes application with full CRUD, search, and writing-assistant features.",
    version="1.0.0",
    debug=settings.debug,
)

# ---------------------------------------------------------------------------
# CORS
# ---------------------------------------------------------------------------
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ---------------------------------------------------------------------------
# Performance logging middleware
# ---------------------------------------------------------------------------
@app.middleware("http")
async def log_request_performance(request: Request, call_next):
    start = time.perf_counter()
    response = await call_next(request)
    elapsed_ms = (time.perf_counter() - start) * 1000
    perf_logger.info("%s %s -> %d (%.2fms)", request.method, request.url.path, response.status_code, elapsed_ms)
    response.headers["X-Process-Time-Ms"] = f"{elapsed_ms:.2f}"
    return response


# ---------------------------------------------------------------------------
# Global exception handlers
# ---------------------------------------------------------------------------
@app.exception_handler(RequestValidationError)
async def validation_exception_handler(request: Request, exc: RequestValidationError):
    error_logger.warning("Validation error on %s: %s", request.url.path, exc.errors())
    return JSONResponse(
        status_code=422,  # the status constant was renamed in newer Starlette
        content={"detail": exc.errors(), "message": "Invalid request data"},
    )


@app.exception_handler(Exception)
async def unhandled_exception_handler(request: Request, exc: Exception):
    error_logger.error("Unhandled exception on %s: %s", request.url.path, exc, exc_info=True)
    return JSONResponse(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        content={"detail": "An unexpected error occurred. Please try again."},
    )


# ---------------------------------------------------------------------------
# Startup
# ---------------------------------------------------------------------------
def on_startup() -> None:
    logger.info("Starting %s (env=%s, debug=%s)", settings.app_name, settings.app_env, settings.debug)
    if settings.is_sqlite:
        # Convenience for local development: auto-create tables for SQLite.
        # Production deployments should run `alembic upgrade head` instead.
        init_db()
        logger.info("SQLite tables ensured via init_db().")
    if not settings.ai_enabled:
        logger.warning("OPENAI_API_KEY is not configured - AI endpoints will return 503 until it is set.")


# ---------------------------------------------------------------------------
# Routers
# ---------------------------------------------------------------------------
app.include_router(health.router)
app.include_router(notes.router)
app.include_router(folders.router)
app.include_router(search.router)
app.include_router(ai.router)

# ---------------------------------------------------------------------------
# Static files + templates (server-rendered frontend shell)
# ---------------------------------------------------------------------------
app.mount("/static", StaticFiles(directory="static"), name="static")
templates = Jinja2Templates(directory="templates")


@app.get("/", include_in_schema=False)
async def serve_index(request: Request):
    return templates.TemplateResponse(request, "index.html", {"app_name": settings.app_name})


@app.get("/editor", include_in_schema=False)
@app.get("/editor/{note_id}", include_in_schema=False)
async def serve_editor(request: Request, note_id: str | None = None):
    return templates.TemplateResponse(
        request, "editor.html", {"app_name": settings.app_name, "note_id": note_id}
    )


@app.get("/settings", include_in_schema=False)
async def serve_settings(request: Request):
    return templates.TemplateResponse(request, "settings.html", {"app_name": settings.app_name})


if __name__ == "__main__":
    import uvicorn

    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=settings.debug)
