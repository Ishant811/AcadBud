import { useState } from "react";
import { WorkspaceLoading } from "@/components/ui/WorkspacePrimitives.jsx";
import {
  PageHeader,
  Action,
  Surface,
  Eyebrow,
  Metric,
  BlankSlate,
  StaleDataNotices,
  Field,
  Tag,
} from "@/components/workspace/WorkspacePageUI.jsx";
import {
  WorkspaceSelect,
  WorkspaceDateField,
} from "@/components/ui/WorkspaceControls.jsx";
import { localDateKey } from "@/lib/format.js";
import {
  ArrowDownRight,
  CalendarDays,
  Check,
  CheckCircle2,
  CircleAlert,
  Clock3,
  Pencil,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { dateLabel } from "./planningDates.js";

export default function StudyPlannerPage({ workspace: w }) {
  const {
    studyPlan = [],
    studyPlanLoading,
    studyPlanError,
    studyPlanStale,
    retryPlan,
    topicRows = [],
    subjects = [],
    deadlines = [],
    addStudyItem,
    generatePlan,
    deleteStudyItem,
    runAction,
    workspaceApi,
    loadPlan,
  } = w;
  const [showForm, setShowForm] = useState(false);
  const [showExamPlanner, setShowExamPlanner] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [mode, setMode] = useState("upcoming");
  const [plannerDay, setPlannerDay] = useState("");
  const todayKey = localDateKey();
  const latestExamDate = new Date(`${todayKey}T12:00:00`);
  latestExamDate.setDate(latestExamDate.getDate() + 89);
  const maxExamDate = localDateKey(latestExamDate);
  const open = studyPlan
    .filter((i) => i.status === "planned")
    .sort((a, b) =>
      String(a.scheduled_for).localeCompare(String(b.scheduled_for)),
    );
  const completed = studyPlan.filter((i) => i.status === "completed");
  const skipped = studyPlan.filter((i) => i.status === "skipped");
  const todayCount = open.filter((i) => i.scheduled_for === todayKey).length;
  const overdue = open.filter((i) => i.scheduled_for < todayKey).length;
  const weekDates = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(`${todayKey}T12:00:00`);
    date.setDate(date.getDate() + index);
    return {
      key: localDateKey(date),
      day: date.toLocaleDateString("en-IN", { weekday: "short" }),
      date: date.getDate(),
    };
  });
  const groups = open
    .filter((item) => !plannerDay || item.scheduled_for === plannerDay)
    .reduce((map, item) => {
      const key = item.scheduled_for || "Unscheduled";
      map.set(key, [...(map.get(key) || []), item]);
      return map;
    }, new Map());

  function openNewSession() {
    const closeCurrentCreateForm = showForm && !editingItem;
    setEditingItem(null);
    setShowForm(!closeCurrentCreateForm);
  }

  function openEditSession(item) {
    setEditingItem(item);
    setShowForm(true);
  }

  async function submitSession(e) {
    if (!editingItem) {
      if (await addStudyItem(e)) setShowForm(false);
      return;
    }
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const saved = await runAction(async () => {
      await workspaceApi.studyPlan.update(editingItem.id, {
        title: String(form.get("title") || "").trim(),
        scheduled_for: String(form.get("scheduled_for") || ""),
        priority: Number(form.get("priority")),
        topic_id: form.get("topic_id") ? Number(form.get("topic_id")) : null,
        notes: String(form.get("notes") || "").trim() || null,
      });
      await loadPlan();
    }, "Study session updated.");
    if (saved) {
      setShowForm(false);
      setEditingItem(null);
    }
  }

  return (
    <div className="fresh-workspace" data-workspace="study-calendar">
      <PageHeader
        page="planner"
        title="Study Planner"
        description="Build an exam-focused plan around your date, available study time, and selected subjects."
        actions={
          <div className="fresh-button-group">
            <Action
              variant="outline"
              onClick={() => setShowExamPlanner((current) => !current)}
            >
              <Sparkles size={15} /> Plan for an exam
            </Action>
            <Action onClick={openNewSession}>
              <Plus size={15} /> Add session
            </Action>
          </div>
        }
      />
      <StaleDataNotices
        items={[
          { stale: studyPlanStale, label: "study sessions", retry: retryPlan },
        ]}
      />
      {showExamPlanner && (
        <Surface className="fresh-form-surface">
          <div className="fresh-section-title">
            <div>
              <Eyebrow>EXAM READINESS</Eyebrow>
              <h2>Plan back from exam day</h2>
              <p>
                Unfinished topics are balanced across your subjects and
                prioritized by official PYQ frequency. A topic is an estimated
                30-minute block; existing planned topics are not duplicated.
              </p>
            </div>
            <Action
              variant="icon"
              onClick={() => setShowExamPlanner(false)}
              title="Close exam planner"
            >
              <X size={16} />
            </Action>
          </div>
          <form
            className="fresh-form-grid"
            onSubmit={async (event) => {
              event.preventDefault();
              const form = new FormData(event.currentTarget);
              const result = await generatePlan({
                endDate: String(form.get("exam_date") || ""),
                itemsPerDay: Number(form.get("daily_hours")) * 2,
                subjectIds: form.getAll("subject_ids").map(Number),
              });
              if (result !== false) setShowExamPlanner(false);
            }}
          >
            <Field label="Exam date">
              <WorkspaceDateField
                aria-label="Exam date"
                name="exam_date"
                type="date"
                min={todayKey}
                max={maxExamDate}
                required
                defaultValue={
                  deadlines.find(
                    (item) =>
                      item.type === "exam" &&
                      !item.done &&
                      item.due_date >= todayKey,
                  )?.due_date || ""
                }
              />
            </Field>
            <Field label="Study time per day">
              <WorkspaceSelect
                aria-label="Study time per day"
                name="daily_hours"
                defaultValue={String(
                  Math.ceil((w.preferences?.study_items_per_day || 2) / 2),
                )}
              >
                <option value="1">About 1 hour · up to 2 topics</option>
                <option value="2">About 2 hours · up to 4 topics</option>
                <option value="3">About 3 hours · up to 6 topics</option>
              </WorkspaceSelect>
            </Field>
            <fieldset className="fresh-form-fieldset">
              <legend>Subjects to include</legend>
              <div className="fresh-form-choice-list">
                {subjects.map((subject) => (
                  <label key={subject.id}>
                    <input
                      type="checkbox"
                      name="subject_ids"
                      value={subject.id}
                      defaultChecked
                    />
                    <span>
                      {subject.code ? `${subject.code} · ` : ""}
                      {subject.name}
                    </span>
                  </label>
                ))}
              </div>
              <small>
                Leave no subjects selected to include all subjects in your
                current syllabus.
              </small>
            </fieldset>
            <div className="fresh-form-actions">
              <Action type="submit">
                <Sparkles size={15} /> Generate exam plan
              </Action>
              <Action variant="quiet" onClick={() => setShowExamPlanner(false)}>
                Cancel
              </Action>
            </div>
          </form>
        </Surface>
      )}
      <div className="fresh-metric-grid four">
        <Metric
          label="Planned sessions"
          value={studyPlanLoading ? "…" : studyPlanError ? "—" : open.length}
          note={
            studyPlanError ? "Could not load sessions" : "Still on the calendar"
          }
          icon={CalendarDays}
        />
        <Metric
          label="Scheduled today"
          value={studyPlanLoading ? "…" : studyPlanError ? "—" : todayCount}
          note="Your current day"
          icon={Clock3}
          tone="tertiary"
        />
        <Metric
          label="Overdue sessions"
          value={studyPlanLoading ? "…" : studyPlanError ? "—" : overdue}
          note="Review and reschedule manually"
          icon={CircleAlert}
          tone="clay"
        />
        <Metric
          label="Completed"
          value={
            studyPlanLoading ? "…" : studyPlanError ? "—" : completed.length
          }
          note="Explicitly marked complete"
          icon={CheckCircle2}
          tone="quaternary"
        />
      </div>
      {showForm && (
        <Surface className="fresh-form-surface">
          <div className="fresh-section-title">
            <div>
              <Eyebrow>
                {editingItem ? "EDIT PLANNED SESSION" : "PLAN A SESSION"}
              </Eyebrow>
              <h2>
                {editingItem ? "Update this study block" : "Add a study block"}
              </h2>
              <p>
                {editingItem
                  ? "Change its title, date, focus or priority. Completion status stays unchanged."
                  : "Pick a date and focus. This will not change your deadlines."}
              </p>
            </div>
            <Action
              variant="icon"
              onClick={() => {
                setShowForm(false);
                setEditingItem(null);
              }}
              title="Close form"
            >
              <X size={16} />
            </Action>
          </div>
          <form
            key={editingItem ? `edit-${editingItem.id}` : "new-session"}
            className="fresh-form-grid"
            onSubmit={submitSession}
          >
            <Field label="Session title">
              <input
                name="title"
                required
                maxLength="180"
                placeholder="Revise eigenvalues"
                defaultValue={editingItem?.title || ""}
              />
            </Field>
            <Field label="Date">
              <WorkspaceDateField
                aria-label="Date"
                name="scheduled_for"
                type="date"
                required
                defaultValue={editingItem?.scheduled_for || todayKey}
              />
            </Field>
            <Field label="Priority">
              <WorkspaceSelect
                aria-label="Priority"
                name="priority"
                defaultValue={String(editingItem?.priority ?? 2)}
              >
                <option value="1">High</option>
                <option value="2">Medium</option>
                <option value="3">Low</option>
              </WorkspaceSelect>
            </Field>
            <Field label="Topic (optional)">
              <WorkspaceSelect
                aria-label="Topic (optional)"
                name="topic_id"
                defaultValue={
                  editingItem?.topic_id == null
                    ? ""
                    : String(editingItem.topic_id)
                }
              >
                <option value="">General study</option>
                {topicRows.map((topic) => (
                  <option value={topic.id} key={topic.id}>
                    {topic.name}
                  </option>
                ))}
              </WorkspaceSelect>
            </Field>
            <Field label="Notes">
              <textarea
                name="notes"
                rows="2"
                maxLength="5000"
                defaultValue={editingItem?.notes || ""}
              />
            </Field>
            <div className="fresh-form-actions">
              <Action type="submit">
                {editingItem ? (
                  <>
                    <Check size={15} /> Save changes
                  </>
                ) : (
                  <>
                    <Plus size={15} /> Add session
                  </>
                )}
              </Action>
              <Action
                variant="quiet"
                onClick={() => {
                  setShowForm(false);
                  setEditingItem(null);
                }}
              >
                Cancel
              </Action>
            </div>
          </form>
        </Surface>
      )}
      <section
        className="ab-planner-week"
        aria-label="Study sessions this week"
      >
        <header>
          <h2>Your next seven days</h2>
          <button
            type="button"
            onClick={() => setPlannerDay("")}
            aria-pressed={!plannerDay}
          >
            Show all sessions
          </button>
        </header>
        <div className="ab-planner-days">
          {weekDates.map((day) => {
            const count = open.filter(
              (item) => item.scheduled_for === day.key,
            ).length;
            return (
              <button
                key={day.key}
                type="button"
                className={plannerDay === day.key ? "is-selected" : ""}
                aria-pressed={plannerDay === day.key}
                aria-label={dateLabel(day.key, {
                  weekday: "long",
                  day: "numeric",
                  month: "long",
                })}
                onClick={() => {
                  setPlannerDay((current) =>
                    current === day.key ? "" : day.key,
                  );
                  setMode("upcoming");
                }}
              >
                <small>{day.day}</small>
                <strong>{day.date}</strong>
                <span>
                  {studyPlanLoading || studyPlanError
                    ? "Not loaded"
                    : count + (count === 1 ? " session" : " sessions")}
                </span>
              </button>
            );
          })}
        </div>
      </section>
      <Surface className="fresh-schedule-board">
        <div className="fresh-section-title">
          <div>
            <Eyebrow>WEEKLY AGENDA</Eyebrow>
            <h2>Your next sessions</h2>
            <p>Grouped by scheduled date in ascending order.</p>
          </div>
          <div className="fresh-mode-switch">
            <button
              className={mode === "upcoming" ? "active" : ""}
              onClick={() => setMode("upcoming")}
              aria-pressed={mode === "upcoming"}
            >
              Upcoming {studyPlanLoading || studyPlanError ? "—" : open.length}
            </button>
            <button
              className={mode === "history" ? "active" : ""}
              onClick={() => setMode("history")}
              aria-pressed={mode === "history"}
            >
              History{" "}
              {studyPlanLoading || studyPlanError
                ? "—"
                : completed.length + skipped.length}
            </button>
          </div>
        </div>
        {studyPlanLoading && !studyPlan.length ? (
          <WorkspaceLoading
            variant="list"
            label="Loading your study sessions"
          />
        ) : studyPlanError && !studyPlan.length ? (
          <BlankSlate
            icon={CircleAlert}
            title="Study plan unavailable"
            body="The request failed, so AcadBud cannot confirm whether your planner is empty."
            action={
              <Action
                variant="outline"
                onClick={() => {
                  void retryPlan().catch(() => {});
                }}
              >
                Retry planner <RefreshCw size={14} />
              </Action>
            }
          />
        ) : mode === "upcoming" ? (
          groups.size ? (
            [...groups.entries()].map(([date, items]) => (
              <section className="fresh-agenda-day" key={date}>
                <div className="fresh-agenda-date">
                  <strong>
                    {date === todayKey
                      ? "Today"
                      : dateLabel(date, { weekday: "short", day: "numeric" })}
                  </strong>
                  <span>
                    {items.length} session{items.length === 1 ? "" : "s"}
                  </span>
                </div>
                <div className="fresh-agenda-items">
                  {items.map((item) => (
                    <div className="fresh-study-task" key={item.id}>
                      <button
                        className="fresh-round-check"
                        onClick={() =>
                          runAction(async () => {
                            await workspaceApi.studyPlan.update(item.id, {
                              status: "completed",
                            });
                            await loadPlan();
                          }, "Session marked complete.")
                        }
                        aria-label={`Mark ${item.title} complete`}
                      >
                        <Check size={14} />
                      </button>
                      <div className="fresh-study-task-copy">
                        <b>{item.title}</b>
                        <span>
                          {item.notes ||
                            topicRows.find(
                              (topic) =>
                                String(topic.id) === String(item.topic_id),
                            )?.name ||
                            "General study"}
                        </span>
                      </div>
                      <Tag
                        tone={
                          item.priority === 1
                            ? "clay"
                            : item.priority === 2
                              ? "sage"
                              : "default"
                        }
                      >
                        {item.priority === 1
                          ? "High"
                          : item.priority === 2
                            ? "Medium"
                            : "Low"}
                      </Tag>
                      <div className="fresh-study-actions">
                        <Action
                          variant="icon"
                          title={`Edit ${item.title}`}
                          ariaLabel={`Edit ${item.title}`}
                          onClick={() => openEditSession(item)}
                        >
                          <Pencil size={14} />
                        </Action>
                        <Action
                          variant="icon"
                          title={`Delete ${item.title}`}
                          ariaLabel={`Delete ${item.title}`}
                          onClick={() => deleteStudyItem(item)}
                        >
                          <Trash2 size={14} />
                        </Action>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            ))
          ) : (
            <BlankSlate
              icon={CalendarDays}
              title={
                plannerDay ? "No sessions on this day" : "No sessions planned"
              }
              body={
                plannerDay
                  ? "Choose another day or add a study session."
                  : "Add a block or generate a seven-day plan from your syllabus."
              }
              action={
                <Action onClick={generatePlan}>
                  <Sparkles size={15} /> Generate a plan
                </Action>
              }
            />
          )
        ) : [...completed, ...skipped].length ? (
          [...completed, ...skipped].map((item) => (
            <div className="fresh-study-task history" key={item.id}>
              <span className="fresh-history-mark">
                {item.status === "completed" ? (
                  <CheckCircle2 size={17} />
                ) : (
                  <ArrowDownRight size={17} />
                )}
              </span>
              <div className="fresh-study-task-copy">
                <b>{item.title}</b>
                <span>
                  {dateLabel(item.scheduled_for)} · {item.status}
                </span>
              </div>
              <Action
                variant="quiet"
                onClick={() =>
                  runAction(async () => {
                    await workspaceApi.studyPlan.update(item.id, {
                      status: "planned",
                    });
                    await loadPlan();
                  }, "Session reopened.")
                }
              >
                Reopen
              </Action>
              <Action
                variant="icon"
                title="Delete session"
                onClick={() => deleteStudyItem(item)}
              >
                <Trash2 size={14} />
              </Action>
            </div>
          ))
        ) : (
          <BlankSlate
            icon={CheckCircle2}
            title="History is empty"
            body="Completed or skipped sessions will be listed here."
          />
        )}
      </Surface>
    </div>
  );
}
