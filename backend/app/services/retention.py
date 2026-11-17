"""Offline case-closure checks against the published 90-day retention policy."""
from datetime import datetime, timedelta, timezone
from uuid import UUID

SCOPES = {"auth_provider", "private_files", "ai_provider", "logs", "backups", "support_case"}


def retention_report(case, *, now=None):
    """Input is an operator-owned case record; return only IDs/status/dates.

    Deadlines are promises/evidence supplied by the operator, not provider API
    verification. Legal exceptions require a separate restricted legal-hold case.
    """
    try:
        if set(case) != {"case_id", "completed_at", "scopes"} or set(case["scopes"]) != SCOPES:
            raise ValueError
        case_id = str(UUID(case["case_id"]))
        completed = datetime.fromisoformat(case["completed_at"].replace("Z", "+00:00"))
        now = now or datetime.now(timezone.utc)
        if completed.tzinfo is None or completed > now:
            raise ValueError
        deadline = completed + timedelta(days=90)
        overdue = []
        for scope, evidence in case["scopes"].items():
            if set(evidence) != {"verified", "expires_at", "erased"} or evidence["verified"] is not True or type(evidence["erased"]) is not bool:
                raise ValueError
            expiry = datetime.fromisoformat(evidence["expires_at"].replace("Z", "+00:00"))
            if expiry.tzinfo is None or expiry > deadline:
                raise ValueError
            if expiry <= now and not evidence["erased"]:
                overdue.append(scope)
        return {"case_id": case_id, "retention_deadline": deadline.isoformat(), "overdue_scopes": sorted(overdue),
                "complete": all(item["erased"] for item in case["scopes"].values())}
    except (ValueError, TypeError, KeyError, AttributeError):
        raise ValueError("Invalid/incomplete closure evidence or retention beyond the 90-day limit. Keep the case open or escalate a documented legal exception.") from None
