"""Spaced-revision scheduling and transparent performance signals."""
from datetime import datetime, timedelta, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import RevisionSchedule


_AUTO_OUTCOMES = {"correct", "incorrect", "needs_review", "unverified", "unanswered"}
_MANUAL_RATINGS = {"again", "hard", "good", "easy"}


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


def _next_good_interval(interval_days: int, repetitions: int, ease_factor: float) -> tuple[int, int, float]:
    if repetitions <= 0:
        interval = 1
    elif repetitions == 1:
        interval = 3
    else:
        interval = max(3, round(max(interval_days, 1) * ease_factor))
    return interval, repetitions + 1, min(3.0, ease_factor + 0.05)


def _apply_signal(schedule: RevisionSchedule, signal: str, now: datetime, *, manual: bool = False) -> None:
    reps = int(schedule.repetitions or 0)
    interval = int(schedule.interval_days or 0)
    ease = float(schedule.ease_factor or 2.3)

    if manual:
        if signal == "again":
            interval, reps, ease = 1, 0, max(1.3, ease - 0.2)
        elif signal == "hard":
            interval, reps, ease = max(1, round(max(interval, 1) * 1.2)), max(1, reps), max(1.3, ease - 0.15)
        elif signal == "good":
            interval, reps, ease = _next_good_interval(interval, reps, ease)
        elif signal == "easy":
            interval, reps, ease = max(4, round(max(interval, 1) * ease * 1.3)), reps + 1, min(3.0, ease + 0.15)
    elif signal == "correct":
        interval, reps, ease = _next_good_interval(interval, reps, ease)
    elif signal == "incorrect":
        interval, reps, ease = 1, 0, max(1.3, ease - 0.2)
    else:
        # Unverified/written/unanswered material must be revisited soon; it does
        # not count as demonstrated mastery and does not reduce the ease factor.
        interval, reps = 1, 0

    schedule.interval_days = interval
    schedule.repetitions = reps
    schedule.ease_factor = round(ease, 2)
    schedule.last_outcome = signal
    schedule.last_reviewed_at = now
    schedule.due_at = now + timedelta(days=interval)
    schedule.review_count = int(schedule.review_count or 0) + 1


def record_outcome(
    db: Session,
    *,
    user_id: int,
    question_id: int,
    topic_id: int | None,
    outcome: str,
    reviewed_at: datetime | None = None,
) -> RevisionSchedule:
    """Record one server-observed answer outcome and advance its schedule."""
    if outcome not in _AUTO_OUTCOMES:
        outcome = "unverified"
    now = reviewed_at or utc_now()
    schedule = db.scalars(
        select(RevisionSchedule).where(
            RevisionSchedule.user_id == user_id,
            RevisionSchedule.question_id == question_id,
        ).with_for_update()
    ).first()
    if schedule is None:
        schedule = RevisionSchedule(
            user_id=user_id,
            question_id=question_id,
            topic_id=topic_id,
            due_at=now,
            interval_days=0,
            repetitions=0,
            ease_factor=2.3,
            last_outcome=outcome,
            review_count=0,
        )
        db.add(schedule)
        db.flush()
    elif topic_id is not None:
        schedule.topic_id = topic_id
    _apply_signal(schedule, outcome, now)
    db.add(schedule)
    return schedule


def record_self_rating(
    db: Session,
    *,
    schedule: RevisionSchedule,
    rating: str,
    reviewed_at: datetime | None = None,
) -> RevisionSchedule:
    if rating not in _MANUAL_RATINGS:
        raise ValueError("Unsupported revision rating")
    _apply_signal(schedule, rating, reviewed_at or utc_now(), manual=True)
    db.add(schedule)
    return schedule
