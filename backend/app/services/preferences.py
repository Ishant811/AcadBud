from sqlalchemy import or_

from app.models.preferences import CollegePreferences, UserPreferences
from app.schemas.preferences import CollegePreferencesIn, UserPreferencesIn


def user_preferences(db, user_id):
    row = db.get(UserPreferences, user_id)
    return UserPreferencesIn.model_validate(row.values if row else {}).model_dump(mode="json")


def college_preferences(db, college_id):
    row = db.get(CollegePreferences, college_id)
    return CollegePreferencesIn.model_validate(row.values if row else {}).model_dump(mode="json")


def inbox_visibility(db, user_id):
    """Hide optional inbox categories; keep their records and all access notices."""
    from app.models import Notification
    prefs = user_preferences(db, user_id)
    hidden = []
    for setting, entities in (
        ("show_announcement_alerts", ["announcement"]),
        ("show_deadline_alerts", ["deadline", "deadline_proposal"]),
    ):
        if not prefs[setting]:
            hidden.extend(entities)
    return or_(Notification.entity_type.is_(None), Notification.entity_type.not_in(hidden))
