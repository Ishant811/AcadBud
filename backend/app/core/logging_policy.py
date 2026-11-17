"""Structured operational logging without interpolated arguments or tracebacks."""
import json
import logging
import logging.config
import re
from datetime import datetime, timezone

MESSAGES = {
    "request.completed", "Request failed", "Error response could not be delivered",
    "PDF job %s failed extraction validation", "PDF job %s exceeded account AI budget",
    "PDF job %s failed provider processing", "PDF job %s failed unexpectedly",
    "Discarded completion for an expired PDF lease", "Expired PDF processing leases recovered",
    "PDF worker started; polling every %.1f seconds", "Processed %d queued PDF job(s)",
    "Queue poll failed; will retry", "Could not delete unused Supabase image %s",
}


class RedactedJSONFormatter(logging.Formatter):
    def format(self, record):
        message = record.msg if isinstance(record.msg, str) and record.msg in MESSAGES else "Service event"
        result = {"timestamp": datetime.now(timezone.utc).isoformat(), "level": record.levelname,
                  "logger": record.name if re.fullmatch(r"[A-Za-z_.]{1,80}", record.name) else "service",
                  "event": message}
        if getattr(record, "method", None) in {"GET", "POST", "PATCH", "PUT", "DELETE", "HEAD", "OPTIONS"}:
            result["method"] = record.method
        route = getattr(record, "route", None)
        if isinstance(route, str) and re.fullmatch(r"/[A-Za-z_/{}/-]{0,200}", route):
            result["route"] = route
        for field in ("status", "duration_ms", "count"):
            value = getattr(record, field, None)
            if type(value) is int and 0 <= value <= 10**12:
                result[field] = value
        error = getattr(record, "error_type", None)
        if isinstance(error, str) and re.fullmatch(r"[A-Za-z_]{1,80}", error):
            result["error_type"] = error
        return json.dumps(result, separators=(",", ":"))


def configure_logging(level="INFO"):
    level = level if level in {"DEBUG", "INFO", "WARNING", "ERROR", "CRITICAL"} else "INFO"
    logging.config.dictConfig({
        "version": 1, "disable_existing_loggers": False,
        "formatters": {"redacted": {"()": RedactedJSONFormatter}},
        "handlers": {"stderr": {"class": "logging.StreamHandler", "formatter": "redacted", "stream": "ext://sys.stderr"}},
        "root": {"handlers": ["stderr"], "level": level},
        "loggers": {name: {"handlers": [], "propagate": True, "level": level}
                    for name in ("uvicorn", "uvicorn.error", "uvicorn.access", "sqlalchemy.engine", "httpx", "httpcore")},
    })
