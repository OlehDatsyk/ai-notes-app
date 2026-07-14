"""
logging_config.py
==================
Centralized logging configuration.

Provides structured, leveled logging for:
  - database operations
  - AI requests / responses
  - errors and exceptions
  - request performance timing

Logs are written to both the console and a rotating file under ./logs/.
"""
import logging
import logging.handlers
import os
import sys
import time
from pathlib import Path

from config import settings

LOG_DIR = Path("logs")
LOG_DIR.mkdir(exist_ok=True)

LOG_FORMAT = "%(asctime)s | %(levelname)-8s | %(name)-20s | %(message)s"
DATE_FORMAT = "%Y-%m-%d %H:%M:%S"


def configure_logging() -> None:
    """Configure the root logger once at application startup."""
    level = getattr(logging, settings.log_level.upper(), logging.INFO)

    root = logging.getLogger()
    root.setLevel(level)
    root.handlers.clear()

    formatter = logging.Formatter(LOG_FORMAT, datefmt=DATE_FORMAT)

    console_handler = logging.StreamHandler(sys.stdout)
    console_handler.setFormatter(formatter)
    root.addHandler(console_handler)

    file_handler = logging.handlers.RotatingFileHandler(
        LOG_DIR / "app.log", maxBytes=5 * 1024 * 1024, backupCount=3, encoding="utf-8"
    )
    file_handler.setFormatter(formatter)
    root.addHandler(file_handler)

    # Quiet down noisy third-party loggers.
    logging.getLogger("uvicorn.access").setLevel(logging.WARNING)
    logging.getLogger("httpx").setLevel(logging.WARNING)


def get_logger(name: str) -> logging.Logger:
    return logging.getLogger(name)


# ---- Dedicated loggers for each concern ----
db_logger = get_logger("app.database")
ai_logger = get_logger("app.ai")
error_logger = get_logger("app.error")
perf_logger = get_logger("app.performance")


class Timer:
    """Small context manager to time a block of code and log the duration."""

    def __init__(self, label: str, logger: logging.Logger = perf_logger):
        self.label = label
        self.logger = logger
        self._start = 0.0

    def __enter__(self) -> "Timer":
        self._start = time.perf_counter()
        return self

    def __exit__(self, exc_type, exc_val, exc_tb) -> None:
        elapsed_ms = (time.perf_counter() - self._start) * 1000
        if exc_type is None:
            self.logger.info("%s completed in %.2fms", self.label, elapsed_ms)
        else:
            self.logger.error("%s failed after %.2fms: %s", self.label, elapsed_ms, exc_val)
