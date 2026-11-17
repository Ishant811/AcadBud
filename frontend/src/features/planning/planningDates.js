export function dateLabel(
  value,
  options = { weekday: "short", day: "numeric", month: "short" },
) {
  if (!value) return "Date not set";
  const date = new Date(`${String(value).slice(0, 10)}T12:00:00`);
  return Number.isNaN(date.getTime())
    ? String(value)
    : date.toLocaleDateString("en-IN", options);
}
export function daysAway(value, now = new Date()) {
  if (!value) return null;
  const date = new Date(`${String(value).slice(0, 10)}T12:00:00`);
  if (Number.isNaN(date.getTime())) return null;
  const today = new Date(now);
  today.setHours(12, 0, 0, 0);
  return Math.round((date.getTime() - today.getTime()) / 86400000);
}
export function dueMeta(item, now) {
  const days = daysAway(item?.due_date, now);
  if (item?.done) return { label: "Completed", tone: "done" };
  if (days === null) return { label: "No date", tone: "neutral" };
  if (days < 0) return { label: `${Math.abs(days)}d overdue`, tone: "urgent" };
  if (days === 0) return { label: "Due today", tone: "urgent" };
  if (days === 1) return { label: "Tomorrow", tone: "soon" };
  if (days <= 7) return { label: `In ${days} days`, tone: "soon" };
  return { label: dateLabel(item.due_date), tone: "neutral" };
}
