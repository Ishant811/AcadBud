"""Safe, transaction-local evidence for explicit business audit events.

This does not infer actions from HTTP responses or record student study activity.
Writers still decide which business action occurred. Session hooks preserve the
evidence before a flush discards ORM history, and enrich the writer's event in
the same transaction. No schema change or historical backfill is required.
"""
from datetime import date, datetime
import json
import re

from sqlalchemy import event, inspect, select
from sqlalchemy.orm import Session

from app.core.database import Base

_SENSITIVE_KEY_PARTS = (
    "password", "passwd", "secret", "token", "authorization", "credential",
    "apikey", "accesskey", "privatekey", "cookie", "sessionid",
    "questiontext", "answertext", "solutiontext", "prompt", "notes", "body",
    "storagepath", "contentblocks", "matrixdata", "options",
)
_MAX_STRING_LENGTH = 1200
_MAX_LIST_ITEMS = 100
_MAX_DETAILS_BYTES = 16384


def _is_sensitive_key(key):
    normalized = re.sub(r"[^a-z0-9]", "", str(key).lower())
    return any(part in normalized for part in _SENSITIVE_KEY_PARTS)


def _sanitize_detail(value, depth=0):
    if depth > 8:
        return "[truncated]"
    if isinstance(value, dict):
        sensitive_change = isinstance(value.get("field"), str) and _is_sensitive_key(value["field"])
        return {str(key)[:120]: "[REDACTED]" if _is_sensitive_key(key) or (sensitive_change and key in {"before", "after"}) else _sanitize_detail(item, depth + 1)
                for key, item in list(value.items())[:100]}
    if isinstance(value, (list, tuple)):
        result = [_sanitize_detail(item, depth + 1) for item in value[:_MAX_LIST_ITEMS]]
        if len(value) > _MAX_LIST_ITEMS:
            result.append(f"[and {len(value) - _MAX_LIST_ITEMS} more items]")
        return result
    if isinstance(value, (date, datetime)):
        return value.isoformat()
    if isinstance(value, str):
        # Keep exports and transcripts one value per line.
        text = re.sub(r"[\x00-\x1f\x7f]", " ", value)
        return text if len(text) <= _MAX_STRING_LENGTH else text[:_MAX_STRING_LENGTH] + "… [truncated]"
    if value is None or isinstance(value, (bool, int, float)):
        return value
    return str(value)[:_MAX_STRING_LENGTH]


def _safe_event_data(value):
    if value is None:
        return None
    cleaned = _sanitize_detail(value)
    try:
        size = len(json.dumps(cleaned, ensure_ascii=False, allow_nan=False).encode("utf-8"))
    except (TypeError, ValueError):
        return {"note": "Event details could not be safely rendered."}
    if size > _MAX_DETAILS_BYTES:
        # Retain identity and the explicit omission notice, never partial JSON.
        context = cleaned.get("_audit", {}) if isinstance(cleaned, dict) else {}
        if not isinstance(context, dict):
            context = {}
        return {"_audit": {key: context[key] for key in ("version", "actor", "target", "college") if key in context},
                "note": "Additional details exceeded the recording limit and were omitted."}
    return cleaned


# Explicit allowlist: values outside it are never copied from ORM objects.
# Text/content fields are represented only by their field names in change lists.
_FIELDS = {
    "users": "email full_name college_id",
    "colleges": "name slug university_id",
    "universities": "name slug country",
    "programs": "college branch year semester",
    "subjects": "code name type program_id",
    "units": "number title subject_id",
    "topics": "code name unit_id",
    "cohorts": "college_id branch admission_year graduation_year",
    "semester_offerings": "cohort_id semester academic_year",
    "class_memberships": "user_id cohort_id role is_active",
    "faculty_assignments": "user_id cohort_id subject_id is_active",
    "syllabus_versions": "code title academic_year status is_public",
    "syllabus_version_subjects": "syllabus_version_id subject_id semester position credits choice_group choice_option code_override name_override type_override",
    "syllabus_version_units": "version_subject_id unit_id position title_override",
    "syllabus_version_topics": "version_unit_id topic_id position name_override",
    "college_syllabus_selections": "cohort_id syllabus_version_id effective_from effective_to is_active",
    "college_subject_overrides": "selection_id version_subject_id code_override name_override type_override",
    "college_unit_overrides": "selection_id version_unit_id title_override position_override",
    "college_topic_overrides": "selection_id version_topic_id name_override position_override is_excluded",
    "questions": "topic_id category exam_year exam_type paper_code question_no marks question_type is_public answer_verified solution_verified frequency_verified",
    "announcements": "title audience_scope college_id cohort_id status",
    "deadlines": "title type due_date subject_id college_id cohort_id publication_status source",
    "classroom_assessments": "title cohort_id subject_id status due_at available_from published_at closed_at duration_minutes attempt_limit",
    "onboarding_invitations": "email role cohort_id subject_id expires_at revoked_at used_at",
    "cohort_access_requests": "user_id cohort_id status",
    "beta_access_requests": "email status college_id cohort_id",
    "blocked_email_domains": "domain reason is_active",
    "app_settings": "key",  # Arbitrary settings may contain secrets; never copy their values.
    "pdf_import_jobs": "original_filename status college_id",
}
_ALIASES = {
    "syllabus_selection": "college_syllabus_selections",
    "syllabus_subject_override": "college_subject_overrides",
    "syllabus_unit_override": "college_unit_overrides",
    "syllabus_topic_override": "college_topic_overrides",
}
_CACHE = "audit_evidence"


def _model(resource_type):
    table = _ALIASES.get(resource_type, resource_type)
    for mapper in Base.registry.mappers:
        name = mapper.local_table.name
        if table == name or table + "s" == name or table.removesuffix("y") + "ies" == name:
            return mapper.class_ if name in _FIELDS else None
    return None


def _label(obj):
    for key in ("title", "name", "full_name", "email", "original_filename", "domain", "code", "key"):
        value = getattr(obj, key, None)
        if value:
            code = getattr(obj, "code", None)
            return str(f"{value} ({code})" if code and code != value else value)[:240]
    if hasattr(obj, "user_id"):
        return f"User #{obj.user_id}" + (f" / cohort #{obj.cohort_id}" if hasattr(obj, "cohort_id") else "")
    if hasattr(obj, "branch"):
        return f"{obj.branch} / {getattr(obj, 'admission_year', getattr(obj, 'year', ''))}"
    return None


def _resource_label(db, obj):
    if obj is None:
        return None
    table = obj.__tablename__
    if table in {"class_memberships", "faculty_assignments"}:
        person = db.get(_model("user"), obj.user_id)
        cohort = db.get(_model("cohort"), obj.cohort_id)
        return " / ".join(str(value) for value in (
            person.email if person else f"User #{obj.user_id}", _label(cohort) if cohort else f"Cohort #{obj.cohort_id}",
            f"Subject #{obj.subject_id}" if table == "faculty_assignments" else None,
        ) if value)[:240]
    for resource, foreign_key in (("subject", "subject_id"), ("unit", "unit_id"), ("topic", "topic_id")):
        if table == f"syllabus_version_{resource}s":
            base = db.get(_model(resource), getattr(obj, foreign_key))
            label_field = {"subject": "name_override", "unit": "title_override", "topic": "name_override"}[resource]
            return getattr(obj, label_field, None) or (_label(base) if base else None)
    return _label(obj)


def _capture(db, _flush_context, _instances):
    from app.models import AuditEvent, College, User

    cache = db.info.setdefault(_CACHE, {})
    for obj in list(db.dirty) + list(db.deleted):
        state = inspect(obj)
        table = state.mapper.local_table
        if table.name not in _FIELDS or not state.identity:
            continue
        key = (table.name, str(state.identity[0]))
        evidence = cache.setdefault(key, {"target": _resource_label(db, obj), "changes": {}})
        evidence["target"] = _resource_label(db, obj) or evidence["target"]
        allowed = set(_FIELDS[table.name].split())
        evidence["fields"] = {name: _sanitize_detail(getattr(obj, name)) for name in allowed if hasattr(obj, name) and getattr(obj, name) is not None}
        for attr in state.mapper.column_attrs:
            history = state.attrs[attr.key].history
            if not history.has_changes():
                continue
            if attr.key not in allowed and not (table.name == "app_settings" and getattr(obj, "key", None) == "registration_mode" and attr.key == "value"):
                # Record that content changed, never its contents or credentials.
                if attr.key in {"question_text", "answer_text", "solution_text", "options", "content_blocks", "matrix_data", "body", "notes"}:
                    evidence["changes"][attr.key] = {"field": attr.key, "values_recorded": False}
                continue
            if history.deleted:
                before = history.deleted[0]
            else:
                # Expired/unloaded attributes do not have an ORM "deleted" value.
                # Read the persisted value before SQL for this flush is emitted.
                before = db.connection().scalar(select(attr.columns[0]).where(list(table.primary_key.columns)[0] == state.identity[0]))
            after = getattr(obj, attr.key)
            previous = evidence["changes"].get(attr.key)
            before = previous.get("before") if previous else _sanitize_detail(before)
            after = _sanitize_detail(after)
            if before == after:
                evidence["changes"].pop(attr.key, None)
            else:
                evidence["changes"][attr.key] = {"field": attr.key, "before": before, "after": after, "values_recorded": True}

    for entry in [obj for obj in db.new if isinstance(obj, AuditEvent)]:
        data = dict(entry.event_data) if isinstance(entry.event_data, dict) else {}
        model = _model(entry.resource_type)
        target = None
        evidence = {}
        if model and entry.resource_id is not None:
            evidence = cache.get((model.__tablename__, str(entry.resource_id)), {})
            # Explicit business writers use the actual row key; old composite keys
            # remain readable but cannot be mistaken for a different row.
            pk = inspect(model).primary_key[0]
            identity = entry.resource_id
            if pk.type.python_type is int:
                identity = int(identity) if str(identity).isdigit() else None
            if identity is not None:
                target = db.get(model, identity)
        if entry.action in {"syllabus.subject_overridden", "syllabus.unit_overridden", "syllabus.topic_overridden"}:
            kind = entry.action.split(".")[1].split("_")[0]
            override_model = _model(f"college_{kind}_override")
            version_key = f"version_{kind}_id"
            version_id = data.get(version_key)
            selection_id = int(entry.resource_id) if str(entry.resource_id).isdigit() else None
            if override_model and version_id and selection_id:
                target = next((obj for obj in db.new if isinstance(obj, override_model) and obj.selection_id == selection_id and getattr(obj, version_key) == version_id), None)
                is_new = target is not None
                if target is None:
                    target = db.scalars(select(override_model).where(override_model.selection_id == selection_id, getattr(override_model, version_key) == version_id)).first()
                if target is not None:
                    evidence = cache.get((override_model.__tablename__, str(target.id)), {})
                    if is_new:
                        evidence = {"changes": {key: {"field": key, "before": None, "after": _sanitize_detail(getattr(target, key)), "values_recorded": True}
                                                 for key in data.get("fields", []) if key in _FIELDS[override_model.__tablename__].split()}}
                    version_model = _model(f"syllabus_version_{kind}")
                    version = db.get(version_model, version_id) if version_model else None
                    evidence = {**evidence, "target": _resource_label(db, version)}
        actor = db.get(User, entry.actor_user_id) if entry.actor_user_id else None
        college = db.get(College, entry.college_id) if entry.college_id else None
        fields = evidence.get("fields", {})
        if target is not None:
            fields = {key: _sanitize_detail(getattr(target, key)) for key in _FIELDS.get(target.__tablename__, "").split() if hasattr(target, key) and getattr(target, key) is not None}
        context = {
            "version": 1,
            "actor": {"name": actor.full_name or actor.email, "email": actor.email} if actor else None,
            "target": evidence.get("target") or _resource_label(db, target),
            "college": college.name if college else None,
            "changes": list(evidence.get("changes", {}).values()),
            "fields": fields,
        }
        # Never trust a caller-provided reserved envelope.
        data["_audit"] = context
        entry.event_data = _safe_event_data(data)


def _clear(db, transaction):
    if transaction.parent is None:
        db.info.pop(_CACHE, None)


def _rollback(db, _transaction):
    # Savepoint rollback invalidates observed flush evidence too. Missing evidence
    # is preferable to attributing rolled-back work to a later action.
    db.info.pop(_CACHE, None)


def install_audit_hooks():
    if not event.contains(Session, "before_flush", _capture):
        event.listen(Session, "before_flush", _capture)
        event.listen(Session, "after_transaction_end", _clear)
        event.listen(Session, "after_soft_rollback", _rollback)


CATEGORY_PREFIXES = {
    "access": ("user.profile_updated", "auth.", "auth_identity.", "college_admin.", "platform_admin.", "membership.", "faculty_assignment.", "onboarding_invitation.", "registration_policy.", "beta_access_request.", "blocked_email_domain.", "cohort_access_request.", "question_bank.", "student.subjects_selected"),
    "curriculum": ("curriculum.", "syllabus", "cohort.", "program.", "university.", "college.", "semester_offering."),
    "content": ("question.", "pdf_import.", "announcement.", "deadline.", "classroom"),
}
CATEGORY_LABELS = {"access": "Access & permissions", "curriculum": "Institutions & syllabus", "content": "Content & publishing", "other": "Other administration"}

ACTION_LABELS = {
    "auth.login_succeeded": "Signed in", "auth.login_failed": "Sign-in unsuccessful",
    "auth_identity.linked": "Account identity linked", "auth_identity.provisioned": "Account provisioned",
    "college_admin.granted": "College administrator access granted", "college_admin.revoked": "College administrator access revoked",
    "platform_admin.granted": "Platform administrator access granted", "platform_admin.revoked": "Platform administrator access revoked",
    "question_bank.contributor_granted": "Question contributor access granted", "question_bank.contributor_revoked": "Question contributor access revoked",
    "registration_policy.updated": "Registration policy changed",
    "curriculum.package_imported": "Curriculum package imported", "curriculum.package_reviewed": "Curriculum source review recorded",
    "curriculum.csv_imported": "Curriculum CSV imported", "question.csv_imported": "Question CSV import completed",
    "question.answer_verification_changed": "Answer verification changed", "question.frequency_verification_changed": "Paper mapping verification changed",
    "pdf_import.queued": "PDF queued for extraction", "pdf_import.reviewed": "PDF question review saved",
    "cohort.syllabus_selected": "Cohort syllabus assigned",
    "syllabus.subject_overridden": "College subject customization changed", "syllabus.unit_overridden": "College unit customization changed", "syllabus.topic_overridden": "College topic customization changed",
    "syllabus_version.public_visibility_changed": "Syllabus public visibility changed",
}


def action_label(action):
    return ACTION_LABELS.get(action, humanize(action.removeprefix("curriculum.").removeprefix("classroom.")))


def category_for(action):
    return next((key for key, prefixes in CATEGORY_PREFIXES.items() if action.startswith(prefixes)), "other")


def humanize(value):
    text = re.sub(r"[._-]+", " ", str(value or "Unknown"))
    return text[:1].upper() + text[1:]


def presentation(entry, actor_email=None, college_name=None):
    data = _safe_event_data(entry.event_data) or {}
    context = data.get("_audit", {}) if isinstance(data, dict) else {}
    if not isinstance(context, dict):
        context = {}
    actor = context.get("actor") or {}
    if not isinstance(actor, dict):
        actor = {}
    changes = context.get("changes") if isinstance(context.get("changes"), list) else []
    # Some business settings are stored as validated JSON rather than mapped
    # scalar attributes. Their explicit recorded pairs are still real evidence.
    if not changes and isinstance(data, dict) and isinstance(data.get("before"), dict) and isinstance(data.get("after"), dict):
        changes = [{"field": field, "before": data["before"][field], "after": data["after"][field], "values_recorded": True}
                   for field in data["before"] if field in data["after"] and data["before"][field] != data["after"][field]]
    def text_value(value):
        return value if isinstance(value, str) and value else None
    target = text_value(context.get("target")) or f"{humanize(entry.resource_type)}" + (f" #{entry.resource_id}" if entry.resource_id else "")
    return {
        "title": action_label(entry.action),
        "category": category_for(entry.action),
        "actor_label": text_value(actor.get("name")) or actor_email or (f"User #{entry.actor_user_id}" if entry.actor_user_id else "Actor not recorded"),
        "actor_email": text_value(actor.get("email")) or actor_email,
        "target_label": target,
        "college_name": text_value(context.get("college")) or college_name,
        "changes": changes,
        "resource_context": context.get("fields") if isinstance(context.get("fields"), dict) else {},
        "record_version": 1 if context.get("version") == 1 else 0,
    }
