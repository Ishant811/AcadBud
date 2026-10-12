VALID_REGISTRATION_MODES = {"invite_only", "approval_required", "open"}


def current_registration_mode(db) -> str:
    # Lazy import avoids loading model metadata before app initialization.
    from app.models import AppSetting
    setting = db.get(AppSetting, "registration_mode")
    return setting.value if setting and setting.value in VALID_REGISTRATION_MODES else "invite_only"
