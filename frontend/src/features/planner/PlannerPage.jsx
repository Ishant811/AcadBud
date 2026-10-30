import Select from "@/components/ui/Select.jsx";
import { useState } from "react";
import { EmptyState, PanelHeader } from "@/components/shared/Primitives.jsx";
import { formatDate } from "@/lib/format.js";

function localDateInputValue(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function dayDistance(value, today = new Date()) {
  const target = new Date(`${String(value).slice(0, 10)}T12:00:00`);
  const current = new Date(
    today.getFullYear(),
    today.getMonth(),
    today.getDate(),
    12,
  );
  return Math.round((target - current) / 86400000);
}

function dayLabel(value, today) {
  const distance = dayDistance(value, today);
  if (distance < 0) return "Overdue";
  if (distance === 0) return "Today";
  if (distance === 1) return "Tomorrow";
  return formatDate(value);
}

export function PlannerPage({
  items,
  topics,
  onAdd,
  onGenerate,
  onUpdate,
  onDelete,
}) {
  const [showForm, setShowForm] = useState(false);
  const today = new Date();
  const todayKey = localDateInputValue(today);
  const pending = items
    .filter((i) => i.status === "planned")
    .sort((a, b) =>
      String(a.scheduled_for).localeCompare(String(b.scheduled_for)),
    );
  const done = items.filter((i) => i.status !== "planned");
  const completedCount = items.filter(
    (item) => item.status === "completed",
  ).length;
  const todayCount = pending.filter(
    (item) => item.scheduled_for === todayKey,
  ).length;
  const overdueCount = pending.filter(
    (item) => item.scheduled_for < todayKey,
  ).length;
  const groupedPending = pending.reduce((groups, item) => {
    const label = dayLabel(item.scheduled_for, today);
    const group = groups.get(label) || [];
    group.push(item);
    groups.set(label, group);
    return groups;
  }, new Map());
  return (
    <div className="page-stack planner-page nook-page-rebuild" data-workspace="planner">
      <div className="page-intro-row">
        <div>
          <span className="eyebrow">PERSONAL STUDY PLAN</span>
          <h2>Make time for what matters.</h2>
          <p>
            Generated tasks prioritize unfinished topics by official PYQ
            frequency. You stay in control.
          </p>
        </div>
        <div className="button-row">
          <button className="btn btn-quiet" onClick={onGenerate}>
            ✦ Generate 7-day plan
          </button>
          <button
            className="btn btn-primary"
            onClick={() => setShowForm(!showForm)}
          >
            ＋ Add task
          </button>
        </div>
      </div>
      {showForm && (
        <form
          className="panel deadline-form"
          onSubmit={async (e) => {
            if (await onAdd(e)) setShowForm(false);
          }}
        >
          <div className="form-grid">
            <label className="field-label">
              Task
              <input
                name="title"
                required
                maxLength="180"
                placeholder="Revise eigenvalues"
              />
            </label>
            <label className="field-label">
              Date
              <input
                type="date"
                name="scheduled_for"
                required
                defaultValue={localDateInputValue()}
              />
            </label>
            <label className="field-label">
              Priority
              <Select name="priority" defaultValue="2">
                <option value="1">High</option>
                <option value="2">Medium</option>
                <option value="3">Low</option>
              </Select>
            </label>
            <label className="field-label">
              Topic (optional)
              <Select name="topic_id">
                <option value="">General task</option>
                {topics.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </Select>
            </label>
            <label className="field-label field-span">
              Notes
              <textarea name="notes" rows="2" />
            </label>
          </div>
          <div className="form-actions">
            <button
              type="button"
              className="btn btn-quiet"
              onClick={() => setShowForm(false)}
            >
              Cancel
            </button>
            <button className="btn btn-primary">Add to plan</button>
          </div>
        </form>
      )}
      <div className="planner-summary" aria-label="Study plan summary">
        <div>
          <b>{pending.length}</b>
          <span>Planned sessions</span>
        </div>
        <div>
          <b>{todayCount}</b>
          <span>Due today</span>
        </div>
        <div className={overdueCount ? "has-overdue" : ""}>
          <b>{overdueCount}</b>
          <span>Overdue</span>
        </div>
        <div>
          <b>{completedCount}</b>
          <span>Completed</span>
        </div>
      </div>
      <section className="panel">
        <PanelHeader
          title="Your schedule"
          subtitle={`${pending.length} planned tasks`}
        />
        {pending.length ? (
          [...groupedPending.entries()].map(([label, groupItems]) => (
            <div className="planner-day-group" key={label}>
              <div
                className={`planner-day-heading${label === "Overdue" ? " overdue" : ""}`}
              >
                <b>{label}</b>
                <span>
                  {groupItems.length} session
                  {groupItems.length === 1 ? "" : "s"}
                </span>
              </div>
              {groupItems.map((item) => (
                <div className="plan-row" key={item.id}>
                  <button
                    type="button"
                    className="round-check"
                    onClick={() => onUpdate(item, "completed")}
                    aria-label={`Mark ${item.title} completed`}
                  />
                  <div className="plan-copy">
                    <b>{item.title}</b>
                    <small>
                      {formatDate(item.scheduled_for)} ·{" "}
                      {item.priority === 1
                        ? "High"
                        : item.priority === 2
                          ? "Medium"
                          : "Low"}{" "}
                      priority
                    </small>
                    {item.notes && <p>{item.notes}</p>}
                  </div>
                  <div className="plan-row-actions">
                    <button
                      type="button"
                      className="text-button"
                      onClick={() => onUpdate(item, "skipped")}
                    >
                      Skip
                    </button>
                    <button
                      type="button"
                      className="text-button plan-delete-button"
                      onClick={() => onDelete(item)}
                      aria-label={`Delete ${item.title}`}
                    >
                      Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ))
        ) : (
          <EmptyState
            title="Your plan is clear"
            text="Add a task or generate a week of study sessions from your syllabus."
            action="Generate a plan"
            onAction={onGenerate}
          />
        )}
      </section>
      <section className="panel">
        <PanelHeader title="History" subtitle="Completed or skipped tasks" />
        {done.length ? (
          done.map((item) => (
            <div className="plan-row muted-row" key={item.id}>
              <span className="round-check checked">
                {item.status === "completed" ? "✓" : "–"}
              </span>
              <div className="plan-copy">
                <b>{item.title}</b>
                <small>
                  {formatDate(item.scheduled_for)} · {item.status}
                </small>
              </div>
              <div className="plan-row-actions">
                <button
                  className="text-button"
                  onClick={() => onUpdate(item, "planned")}
                >
                  Reopen
                </button>
                <button
                  className="text-button plan-delete-button"
                  onClick={() => onDelete(item)}
                  aria-label={`Delete ${item.title}`}
                >
                  Delete
                </button>
              </div>
            </div>
          ))
        ) : (
          <p className="muted panel-padding">
            Your completed sessions will show up here.
          </p>
        )}
      </section>
    </div>
  );
}
