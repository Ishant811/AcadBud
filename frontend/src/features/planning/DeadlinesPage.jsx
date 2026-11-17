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
  CalendarClock,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  Clock3,
  ListChecks,
  Plus,
  RefreshCw,
  Search,
  X,
} from "lucide-react";
import { confirmAction } from "@/lib/confirmAction.js";
import DeadlineLine from "@/components/workspace/DeadlineLine.jsx";
import { dateLabel, daysAway, dueMeta } from "./planningDates.js";

export default function DeadlinesPage({ workspace: w }) {
  const {
    deadlines = [],
    deadlinesLoading,
    deadlinesError,
    deadlinesStale,
    retryDeadlines,
    officialDeadlinesUnavailable,
    officialDeadlinesError,
    subjects = [],
    context,
    pendingProposals = [],
    pendingProposalsLoading,
    pendingProposalsError,
    pendingProposalsStale,
    retryPendingProposals,
    addDeadline,
    toggleDeadline,
    proposeOfficialDeadline,
    createClassDeadline,
    decideDeadlineProposal,
    workspaceApi,
    runAction,
  } = w;
  const [mode, setMode] = useState("");
  const [editingDeadline, setEditingDeadline] = useState(null);
  const [filter, setFilter] = useState("open");
  const [query, setQuery] = useState("");
  const [month, setMonth] = useState(
    () => new Date(new Date().getFullYear(), new Date().getMonth(), 1),
  );
  const [day, setDay] = useState("");
  async function saveEditedDeadline(event) {
    event.preventDefault();
    if (!editingDeadline) return;
    const form = new FormData(event.currentTarget);
    const saved = await runAction(async () => {
      await workspaceApi.deadlines.update(editingDeadline.id, {
        title: String(form.get("title") || "").trim(),
        type: String(form.get("type") || "assignment"),
        due_date: String(form.get("due_date") || ""),
        subject_id: form.get("subject_id")
          ? Number(form.get("subject_id"))
          : null,
        notes: String(form.get("notes") || "").trim() || null,
      });
      await retryDeadlines();
    }, "Personal reminder updated.");
    if (saved) setEditingDeadline(null);
  }
  async function deletePersonalDeadline(item) {
    if (!item || item.source !== "user" || item.owner_id == null) return;
    const confirmed = await confirmAction(
      `Delete the personal reminder “${item.title}”? This cannot be undone.`,
    );
    if (!confirmed) return;
    const deleted = await runAction(async () => {
      await workspaceApi.deadlines.remove(item.id);
      await retryDeadlines();
    }, "Personal reminder deleted.");
    if (deleted && String(editingDeadline?.id) === String(item.id))
      setEditingDeadline(null);
  }
  const faculty = context?.faculty_assignments || [];
  const cohorts = [
    ...new Map(
      [
        ...(context?.classes || []).filter((c) => c.role === "cr"),
        ...faculty.map((a) => ({
          ...a,
          role: "faculty",
          cohort_id: a.cohort_id,
        })),
      ].map((c) => [String(c.cohort_id), c]),
    ).values(),
  ];
  const open = deadlines.filter((d) => !d.done);
  const overdue = open.filter(
    (d) => daysAway(d.due_date) !== null && daysAway(d.due_date) < 0,
  );
  const todayItems = open.filter((d) => daysAway(d.due_date) === 0);
  const visible = deadlines
    .filter((item) => {
      const m = dueMeta(item);
      const text =
        `${item.title} ${item.type} ${subjects.find((s) => String(s.id) === String(item.subject_id))?.name || ""}`.toLowerCase();
      return (
        (filter === "open"
          ? !item.done
          : filter === "overdue"
            ? !item.done && m.tone === "urgent" && daysAway(item.due_date) < 0
            : item.done) && text.includes(query.trim().toLowerCase())
      );
    })
    .sort(
      (a, b) => (daysAway(a.due_date) ?? 9999) - (daysAway(b.due_date) ?? 9999),
    );
  const firstDate = new Date(month.getFullYear(), month.getMonth(), 1);
  const start = new Date(firstDate);
  start.setDate(1 - ((start.getDay() + 6) % 7));
  const cal = Array.from({ length: 42 }, (_, i) => {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    return d;
  });
  return (
    <div className="fresh-workspace" data-workspace="commitments">
      <PageHeader
        page="deadlines"
        title="Deadlines"
        description="Personal reminders, shared deadlines, and proposals are tracked separately."
        actions={
          <div className="fresh-button-group">
            <Action
              variant="outline"
              onClick={() => {
                setEditingDeadline(null);
                setMode(mode === "personal" ? "" : "personal");
              }}
            >
              <Plus size={15} /> Personal
            </Action>
            {faculty.length > 0 && (
              <Action
                variant="outline"
                onClick={() => {
                  setEditingDeadline(null);
                  setMode(mode === "class" ? "" : "class");
                }}
              >
                <Plus size={15} /> Class deadline
              </Action>
            )}
            {(context?.classes || []).some((c) => c.role === "cr") && (
              <Action
                variant="quiet"
                onClick={() => {
                  setEditingDeadline(null);
                  setMode(mode === "proposal" ? "" : "proposal");
                }}
              >
                <Plus size={15} /> Propose official
              </Action>
            )}
          </div>
        }
      />
      <StaleDataNotices
        items={[
          {
            stale: deadlinesStale,
            label: "commitments",
            retry: retryDeadlines,
          },
          {
            stale: pendingProposalsStale,
            label: "deadline proposals",
            retry: retryPendingProposals,
          },
        ]}
      />
      <div className="fresh-metric-grid four">
        <Metric
          label="Still to do"
          value={deadlinesLoading ? "…" : deadlinesError ? "—" : open.length}
          note={
            deadlinesError ? "Could not load commitments" : "Open commitments"
          }
          icon={ListChecks}
        />
        <Metric
          label="Overdue"
          value={deadlinesLoading ? "…" : deadlinesError ? "—" : overdue.length}
          note="Needs attention"
          icon={CircleAlert}
          tone="clay"
        />
        <Metric
          label="Due today"
          value={
            deadlinesLoading ? "…" : deadlinesError ? "—" : todayItems.length
          }
          note="Current day"
          icon={Clock3}
          tone="tertiary"
        />
        <Metric
          label="Completed"
          value={
            deadlinesLoading
              ? "…"
              : deadlinesError
                ? "—"
                : deadlines.filter((d) => d.done).length
          }
          note="Marked done"
          icon={CheckCircle2}
          tone="quaternary"
        />
      </div>
      {officialDeadlinesUnavailable && (
        <div className="fresh-message is-error" role="status">
          <span>
            {officialDeadlinesError ||
              "Official class deadlines could not be loaded. Personal and shared reminders remain available."}
          </span>
          <Action
            variant="outline"
            onClick={() => {
              void retryDeadlines().catch(() => {});
            }}
          >
            <RefreshCw size={14} /> Retry deadlines
          </Action>
        </div>
      )}
      {pendingProposalsError && (
        <div className="fresh-message is-error" role="alert">
          <span>Official deadline proposals could not be loaded.</span>
          <Action
            variant="outline"
            onClick={() => {
              void retryPendingProposals().catch(() => {});
            }}
          >
            <RefreshCw size={14} /> Retry proposals
          </Action>
        </div>
      )}
      {mode && (
        <Surface className="fresh-form-surface">
          <div className="fresh-section-title">
            <div>
              <Eyebrow>NEW COMMITMENT</Eyebrow>
              <h2>
                {mode === "personal"
                  ? "Add a private reminder"
                  : mode === "class"
                    ? "Publish a class deadline"
                    : "Propose an official deadline"}
              </h2>
              <p>
                {mode === "personal"
                  ? "Visible only within the scope supported by your account."
                  : mode === "class"
                    ? "This is shared to the selected cohort."
                    : "The proposal is sent to faculty for approval before it becomes official."}
              </p>
            </div>
            <Action
              variant="icon"
              onClick={() => setMode("")}
              title="Close form"
            >
              <X size={16} />
            </Action>
          </div>
          <form
            className="fresh-form-grid"
            onSubmit={async (e) => {
              const fn =
                mode === "personal"
                  ? addDeadline
                  : mode === "class"
                    ? createClassDeadline
                    : proposeOfficialDeadline;
              if (await fn(e)) setMode("");
            }}
          >
            <Field label="Title">
              <input
                name="title"
                maxLength="200"
                required
                placeholder="e.g. Discrete mathematics assignment"
              />
            </Field>
            <Field label="Type">
              <WorkspaceSelect aria-label="Type" name="type">
                <option value="assignment">Assignment</option>
                <option value="exam">Exam</option>
                <option value="personal">Personal</option>
                <option value="quiz">Quiz</option>
              </WorkspaceSelect>
            </Field>
            <Field label="Due date">
              <WorkspaceDateField
                aria-label="Due date"
                name="due_date"
                type="date"
                required
                defaultValue={localDateKey()}
              />
            </Field>
            <Field label="Subject (optional)">
              <WorkspaceSelect
                aria-label="Subject (optional)"
                name="subject_id"
                defaultValue=""
              >
                <option value="">No subject</option>
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.code} · {s.name}
                  </option>
                ))}
              </WorkspaceSelect>
            </Field>
            {mode !== "personal" && (
              <Field label="Cohort">
                <WorkspaceSelect
                  aria-label="Cohort"
                  name="cohort_id"
                  required
                  defaultValue={String(cohorts[0]?.cohort_id || "")}
                >
                  <option value="">Select cohort</option>
                  {cohorts.map((c) => (
                    <option key={c.cohort_id} value={c.cohort_id}>
                      {c.college_name || "College"} · {c.branch || "Class"} ·{" "}
                      {c.admission_year || "—"}
                    </option>
                  ))}
                </WorkspaceSelect>
              </Field>
            )}
            <Field label="Notes">
              <textarea
                name="notes"
                rows="2"
                maxLength="4000"
                placeholder="Optional instructions"
              />
            </Field>
            <div className="fresh-form-actions">
              <Action type="submit">
                <Check size={15} />{" "}
                {mode === "proposal"
                  ? "Send proposal"
                  : mode === "class"
                    ? "Publish deadline"
                    : "Save reminder"}
              </Action>
              <Action variant="quiet" onClick={() => setMode("")}>
                Cancel
              </Action>
            </div>
          </form>
        </Surface>
      )}
      {editingDeadline && !mode && (
        <Surface className="fresh-form-surface fresh-deadline-edit-surface">
          <div className="fresh-section-title">
            <div>
              <Eyebrow>EDIT PERSONAL REMINDER</Eyebrow>
              <h2>Update this commitment</h2>
              <p>
                Only your personal reminders can be edited here. Shared and
                official class deadlines remain controlled by their authorized
                owners.
              </p>
            </div>
            <Action
              variant="icon"
              onClick={() => setEditingDeadline(null)}
              title="Close editor"
            >
              <X size={16} />
            </Action>
          </div>
          <form className="fresh-form-grid" onSubmit={saveEditedDeadline}>
            <Field label="Title">
              <input
                name="title"
                maxLength="200"
                required
                defaultValue={editingDeadline.title || ""}
              />
            </Field>
            <Field label="Type">
              <WorkspaceSelect
                aria-label="Type"
                name="type"
                defaultValue={editingDeadline.type || "assignment"}
              >
                <option value="assignment">Assignment</option>
                <option value="exam">Exam</option>
                <option value="personal">Personal</option>
                <option value="quiz">Quiz</option>
              </WorkspaceSelect>
            </Field>
            <Field label="Due date">
              <WorkspaceDateField
                aria-label="Due date"
                name="due_date"
                type="date"
                required
                defaultValue={String(editingDeadline.due_date || "").slice(
                  0,
                  10,
                )}
              />
            </Field>
            <Field label="Subject (optional)">
              <WorkspaceSelect
                aria-label="Subject (optional)"
                name="subject_id"
                defaultValue={
                  editingDeadline.subject_id == null
                    ? ""
                    : String(editingDeadline.subject_id)
                }
              >
                <option value="">No subject</option>
                {subjects.map((subject) => (
                  <option key={subject.id} value={subject.id}>
                    {subject.code} · {subject.name}
                  </option>
                ))}
              </WorkspaceSelect>
            </Field>
            <Field label="Notes">
              <textarea
                name="notes"
                rows="3"
                maxLength="4000"
                defaultValue={editingDeadline.notes || ""}
              />
            </Field>
            <div className="fresh-form-actions">
              <Action type="submit">
                <Check size={15} /> Save changes
              </Action>
              <Action variant="quiet" onClick={() => setEditingDeadline(null)}>
                Cancel
              </Action>
            </div>
          </form>
        </Surface>
      )}
      {Boolean(context?.is_platform_admin || faculty.length) &&
        !pendingProposalsLoading &&
        !pendingProposalsError &&
        pendingProposals.length > 0 && (
          <Surface className="fresh-review-queue">
            <div className="fresh-section-title">
              <div>
                <Eyebrow>REVIEW QUEUE</Eyebrow>
                <h2>Official deadline proposals</h2>
              </div>
              <Tag tone="clay">{pendingProposals.length} pending</Tag>
            </div>
            {pendingProposals.map((item) => (
              <div className="fresh-proposal-row" key={item.id}>
                <div>
                  <b>{item.title}</b>
                  <span>
                    {item.type} · {dateLabel(item.due_date)} · cohort{" "}
                    {item.cohort_id}
                  </span>
                  {item.notes && <p>{item.notes}</p>}
                </div>
                <div className="fresh-button-group">
                  <Action
                    variant="sage"
                    onClick={() => decideDeadlineProposal(item, "approved")}
                  >
                    <Check size={14} /> Approve
                  </Action>
                  <Action
                    variant="quiet"
                    onClick={() => decideDeadlineProposal(item, "rejected")}
                  >
                    Decline
                  </Action>
                </div>
              </div>
            ))}
          </Surface>
        )}
      <div className="fresh-deadline-layout">
        <Surface className="fresh-deadline-list-board">
          <div className="fresh-section-title">
            <div>
              <Eyebrow>THE QUEUE</Eyebrow>
              <h2>All commitments</h2>
              <p>Sort and filter by what needs doing.</p>
            </div>
            <Tag>
              {deadlinesLoading || deadlinesError
                ? "— items"
                : `${visible.length} items`}
            </Tag>
          </div>
          <label className="fresh-search">
            <Search size={16} />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search title or subject"
              aria-label="Search commitments"
            />
          </label>
          <div className="fresh-mode-switch fresh-filter-switch">
            {[
              [
                "open",
                `Open ${deadlinesError || deadlinesLoading ? "—" : open.length}`,
              ],
              [
                "overdue",
                `Overdue ${deadlinesError || deadlinesLoading ? "—" : overdue.length}`,
              ],
              [
                "done",
                `Completed ${deadlinesError || deadlinesLoading ? "—" : deadlines.length - open.length}`,
              ],
            ].map(([id, label]) => (
              <button
                key={id}
                onClick={() => setFilter(id)}
                className={filter === id ? "active" : ""}
                aria-pressed={filter === id}
              >
                {label}
              </button>
            ))}
          </div>
          {deadlinesLoading ? (
            <WorkspaceLoading variant="list" label="Loading commitments" />
          ) : deadlinesError ? (
            <BlankSlate
              icon={CircleAlert}
              title="Commitments unavailable"
              body="The request failed, so AcadBud cannot confirm whether your list is empty."
              action={
                <Action
                  variant="outline"
                  onClick={() => {
                    void retryDeadlines().catch(() => {});
                  }}
                >
                  Retry commitments <RefreshCw size={14} />
                </Action>
              }
            />
          ) : visible.length ? (
            visible.map((item) => (
              <DeadlineLine
                key={item.id}
                item={item}
                subjects={subjects}
                onToggle={toggleDeadline}
                canEdit={item.source === "user" && item.owner_id != null}
                onEdit={(deadline) => {
                  setMode("");
                  setEditingDeadline(deadline);
                }}
                onDelete={deletePersonalDeadline}
              />
            ))
          ) : (
            <BlankSlate
              icon={CalendarClock}
              title="No commitments in this view"
              body={
                query
                  ? "Change your search or clear the filters."
                  : "Create a reminder or switch to completed items."
              }
              action={
                <Action
                  variant="outline"
                  onClick={() => {
                    setQuery("");
                    setFilter("open");
                  }}
                >
                  Reset view
                </Action>
              }
            />
          )}
        </Surface>
        <Surface className="fresh-calendar-board">
          <div className="fresh-section-title">
            <div>
              <Eyebrow>CALENDAR</Eyebrow>
              <h2>
                {month.toLocaleDateString("en-IN", {
                  month: "long",
                  year: "numeric",
                })}
              </h2>
            </div>
            <div className="fresh-button-group">
              <Action
                variant="icon"
                title="Previous month"
                onClick={() =>
                  setMonth(
                    new Date(month.getFullYear(), month.getMonth() - 1, 1),
                  )
                }
              >
                <ChevronLeft size={15} />
              </Action>
              <Action
                variant="icon"
                title="Next month"
                onClick={() =>
                  setMonth(
                    new Date(month.getFullYear(), month.getMonth() + 1, 1),
                  )
                }
              >
                <ChevronRight size={15} />
              </Action>
            </div>
          </div>
          {deadlinesLoading ? (
            <WorkspaceLoading variant="table" label="Loading calendar" />
          ) : deadlinesError ? (
            <BlankSlate
              icon={CircleAlert}
              title="Calendar unavailable"
              body="Commitments could not be loaded, so dates are not being shown as empty."
              action={
                <Action
                  variant="outline"
                  onClick={() => {
                    void retryDeadlines().catch(() => {});
                  }}
                >
                  Retry calendar <RefreshCw size={14} />
                </Action>
              }
            />
          ) : (
            <>
              <div className="fresh-calendar-grid" key={month.getTime()}>
                {["M", "T", "W", "T", "F", "S", "S"].map((d, i) => (
                  <span key={`${d}-${i}`}>{d}</span>
                ))}
                {cal.map((date) => {
                  const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
                  const entries = deadlines.filter(
                    (item) => item.due_date === key,
                  );
                  const sameMonth = date.getMonth() === month.getMonth();
                  return (
                    <button
                      key={key}
                      className={`${sameMonth ? "" : "outside"}${day === key ? " selected" : ""}${key === localDateKey() ? " today" : ""}${entries.length ? " has-items" : ""}`}
                      onClick={() => setDay(key)}
                      aria-pressed={day === key}
                      aria-label={`${dateLabel(key, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}${entries.length ? `, ${entries.length} commitments` : ""}`}
                    >
                      <span>{date.getDate()}</span>
                      {entries.length > 0 && <i />}
                    </button>
                  );
                })}
              </div>
              <div className="fresh-calendar-agenda">
                <div>
                  <b>
                    {day
                      ? dateLabel(day, {
                          weekday: "long",
                          day: "numeric",
                          month: "long",
                        })
                      : "Choose a day"}
                  </b>
                  <small>
                    {day
                      ? deadlines.filter((item) => item.due_date === day).length
                      : "Select a date to inspect commitments"}
                  </small>
                </div>
                {day &&
                  deadlines
                    .filter((item) => item.due_date === day)
                    .map((item) => (
                      <div key={item.id}>
                        <span>{item.title}</span>
                        <Tag tone={dueMeta(item).tone}>
                          {dueMeta(item).label}
                        </Tag>
                      </div>
                    ))}
              </div>
            </>
          )}
        </Surface>
      </div>
    </div>
  );
}
