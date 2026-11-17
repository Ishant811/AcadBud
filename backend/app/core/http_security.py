"""Response policy shared by API routes, including rejected requests."""
import logging
from time import perf_counter

logger = logging.getLogger("acadbud.http")


async def secure_responses(request, call_next):
    started = perf_counter()
    response = await call_next(request)
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("X-Frame-Options", "DENY")
    response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
    if request.headers.get("authorization") or request.url.path.startswith(("/auth/", "/me/")):
        response.headers["Cache-Control"] = "no-store"
        response.headers["Pragma"] = "no-cache"
    logger.info("request.completed", extra={"method": request.method, "route": getattr(request.scope.get("route"), "path", None),
                 "status": response.status_code, "duration_ms": int((perf_counter() - started) * 1000)})
    return response
