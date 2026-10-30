import Select from "@/components/ui/Select.jsx";
import { useState } from "react";
import {
  ArrowRight,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Plus,
  Search,
} from "lucide-react";
import { EmptyState, PanelHeader } from "@/components/shared/Primitives.jsx";
import { formatDate } from "@/lib/format.js";

function localDateInputValue(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function addDays(value, count) {
  const date = new Date(`${value}T12:00:00`);
  date.setDate(date.getDate() + count);
  return localDateInputValue(date);
}

function formatLongDate(value) {
  if (!value) return "Date not set";
  const date = new Date(`${String(value).slice(0, 10)}T12:00:00`);
  return Number.isNaN(date.getTime())
    ? String(value)
    : date.toLocaleDateString("en-IN", {
        weekday: "long",
        month: "long",
        day: "numeric",
      });
}

export function DeadlinesPage({
  deadlines,
  subjects,
  context,
  pendingProposals,
  onAdd,
  onToggle,
  onPropose,
  onCreateClassDeadline,
  onDecision,
}) {
  const now = new Date();
  const todayKey = localDateInputValue(now);
  const [calendarMonth, setCalendarMonth] = useState(
    () => new Date(now.getFullYear(), now.getMonth(), 1),
  );
  const [selectedDate, setSelectedDate] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [showProposal, setShowProposal] = useState(false);
  const [showClassForm, setShowClassForm] = useState(false);
  const [activeFilter, setActiveFilter] = useState("todo");
  const [searchTerm, setSearchTerm] = useState("");
  const facultyAssignments = context?.faculty_assignments || [];
  const facultyClasses = [
    ...new Map(
      facultyAssignments.map((a) => [String(a.cohort_id), a]),
    ).values(),
  ];
  const [classCohortId, setClassCohortId] = useState(
    String(facultyClasses[0]?.cohort_id || ""),
  );
  const selectedFacultyAssignments = facultyAssignments.filter(
    (a) => String(a.cohort_id) === String(classCohortId),
  );
  const classSubjects = selectedFacultyAssignments;
  const crClasses = (context?.classes || []).filter((c) => c.role === "cr");
  const canReview = Boolean(
    context?.is_platform_admin || facultyAssignments.length,
  );
  const pending = deadlines
    .filter((d) => !d.done)
    .sort((a, b) => {
      if (!a.due_date && !b.due_date) return 0;
      if (!a.due_date) return 1;
      if (!b.due_date) return -1;
      const aOverdue = a.due_date < todayKey;
      const bOverdue = b.due_date < todayKey;
      if (aOverdue && !bOverdue) return -1;
      if (bOverdue && !aOverdue) return 1;
      if (aOverdue && bOverdue) {
        return String(b.due_date).localeCompare(String(a.due_date));
      }
      return String(a.due_date).localeCompare(String(b.due_date));
    });
  const done = deadlines.filter((d) => d.done);
  const overdueCount = pending.filter((d) => d.due_date < todayKey).length;
  const dueTodayCount = pending.filter((d) => d.due_date === todayKey).length;
  const dueSoonCount = pending.filter(
    (d) => d.due_date >= todayKey && d.due_date <= addDays(todayKey, 7),
  ).length;
  const nextDeadline = pending[0] || null;
  const parsedDueDate = nextDeadline?.due_date
    ? new Date(`${nextDeadline.due_date}T12:00:00`)
    : null;
  const daysUntilNext = parsedDueDate && !Number.isNaN(parsedDueDate.getTime())
    ? Math.round(
        (parsedDueDate.getTime() -
          new Date(`${todayKey}T12:00:00`).getTime()) /
          86400000,
      )
    : null;
  const visibleDeadlines = deadlines.filter((item) => {
    const matchesFilter =
      activeFilter === "done"
        ? item.done
        : activeFilter === "overdue"
          ? !item.done && item.due_date && item.due_date < todayKey
          : !item.done;
    const subject = subjects.find(
      (entry) => String(entry.id) === String(item.subject_id),
    );
    const matchesSearch = `${item.title} ${item.type} ${subject?.name || ""} ${subject?.code || ""}`
      .toLowerCase()
      .includes(searchTerm.trim().toLowerCase());
    return matchesFilter && matchesSearch;
  }).sort((a, b) => {
    if (!a.due_date && !b.due_date) return 0;
    if (!a.due_date) return 1;
    if (!b.due_date) return -1;
    const aOverdue = a.due_date < todayKey;
    const bOverdue = b.due_date < todayKey;
    if (aOverdue && !bOverdue) return -1;
    if (bOverdue && !aOverdue) return 1;
    if (aOverdue && bOverdue) {
      return String(b.due_date).localeCompare(String(a.due_date));
    }
    return String(a.due_date).localeCompare(String(b.due_date));
  });
  const monthStart = new Date(
    calendarMonth.getFullYear(),
    calendarMonth.getMonth(),
    1,
  );
  const gridStart = new Date(monthStart);
  gridStart.setDate(monthStart.getDate() - ((monthStart.getDay() + 6) % 7));
  const calendarDays = Array.from({ length: 42 }, (_, index) => {
    const date = new Date(gridStart);
    date.setDate(gridStart.getDate() + index);
    return date;
  });
  const selectedDayDeadlines = selectedDate
    ? deadlines.filter((item) => item.due_date === selectedDate)
    : [];
  return (
    <div className="page-stack deadlines-page after-dark-dashboard nook-page-rebuild" data-workspace="deadlines">
      <div className="deadline-page-heading">
        <div>
          <p className="deadline-today-label">{new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" })}</p>
          <h2>Your deadlines, at a glance.</h2>
          <p>Keep personal reminders and shared class commitments in one place.</p>
        </div>
        <div className="button-row">
          <button
            className="deadline-add-button"
            onClick={() => setShowForm(!showForm)}
          >
            <Plus size={17} /> Personal deadline
          </button>
          {facultyClasses.length > 0 && (
            <button
              className="deadline-secondary-button"
              onClick={() => setShowClassForm(!showClassForm)}
            >
              <Plus size={17} /> Create class deadline
            </button>
          )}
          {crClasses.length > 0 && (
            <button
              className="deadline-secondary-button"
              onClick={() => setShowProposal(!showProposal)}
            >
              <Plus size={17} /> Propose official deadline
            </button>
          )}
        </div>
      </div>
      <section className="deadline-next-card" aria-label="Next deadline">
        <div className="deadline-next-copy">
          <span className="deadline-next-eyebrow"><Clock3 size={14} /> NEXT DEADLINE</span>
          <h3>{nextDeadline?.title || "You're all caught up."}</h3>
          <p>
            {nextDeadline
              ? `${subjects.find((subject) => String(subject.id) === String(nextDeadline.subject_id))?.name || nextDeadline.type || "Personal reminder"} · ${formatLongDate(nextDeadline.due_date)}`
              : "Add a reminder whenever something important comes up."}
          </p>
          <div className="deadline-next-actions">
            {nextDeadline ? (
              <>
                <button className="deadline-add-button dark" type="button" onClick={() => onToggle(nextDeadline)}>
                  Mark as done <Check size={16} />
                </button>
                <button className="deadline-secondary-button dark-outline" type="button" onClick={() => document.getElementById("deadline-calendar")?.scrollIntoView({ behavior: "smooth", block: "start" })}>
                  Open calendar <ArrowRight size={16} />
                </button>
              </>
            ) : (
              <button className="deadline-add-button dark" type="button" onClick={() => setShowForm(true)}>
                Add a deadline <Plus size={16} />
              </button>
            )}
          </div>
        </div>
        <div className="deadline-next-count" aria-label={
          !nextDeadline ? "No upcoming deadlines" : daysUntilNext === null ? "Date not set" : daysUntilNext < 0 ? `${Math.abs(daysUntilNext)} days overdue` : daysUntilNext === 0 ? "Due today" : `${daysUntilNext} days left`
        }>
          <strong>{!nextDeadline ? "✓" : daysUntilNext === null ? "—" : Math.abs(daysUntilNext)}</strong>
          <span>{!nextDeadline ? "all clear" : daysUntilNext === null ? "date not set" : daysUntilNext < 0 ? "days overdue" : daysUntilNext === 0 ? "due today" : daysUntilNext === 1 ? "day left" : "days left"}</span>
        </div>
      </section>
      <div className="deadline-summary-strip deadline-summary-cards">
        <div className={overdueCount ? "has-overdue" : ""}><b>{overdueCount}</b><span>Overdue</span></div>
        <div><b>{dueTodayCount}</b><span>Due today</span></div>
        <div><b>{dueSoonCount}</b><span>Due this week</span></div>
        <div><b>{done.length}</b><span>Completed</span></div>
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
              Title
              <input
                name="title"
                required
                maxLength="200"
                placeholder="e.g. Mathematics assignment 2"
              />
            </label>
            <label className="field-label">
              Type
              <Select name="type">
                <option value="assignment">Assignment</option>
                <option value="exam">Exam</option>
                <option value="personal">Personal</option>
              </Select>
            </label>
            <label className="field-label">
              Due date
              <input
                type="date"
                name="due_date"
                required
                defaultValue={localDateInputValue()}
              />
            </label>
            <label className="field-label">
              Subject
              <Select name="subject_id">
                <option value="">No subject</option>
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.code} · {s.name}
                  </option>
                ))}
              </Select>
            </label>
            <label className="field-label field-span">
              Notes
              <textarea
                name="notes"
                rows="2"
                placeholder="Anything you want to remember…"
              />
            </label>
          </div>
          <div className="form-actions">
            <button
              className="btn btn-quiet"
              type="button"
              onClick={() => setShowForm(false)}
            >
              Cancel
            </button>
            <button className="btn btn-primary">Save deadline</button>
          </div>
        </form>
      )}
      {showClassForm && facultyClasses.length > 0 && (
        <form
          className="panel deadline-form"
          onSubmit={async (e) => {
            if (await onCreateClassDeadline(e)) setShowClassForm(false);
          }}
        >
          <div className="panel-header">
            <div>
              <h2>Create an official class deadline</h2>
              <p>
                Published immediately to students in the selected cohort.
                Faculty assignment permissions are checked by the server.
              </p>
            </div>
          </div>
          <div className="form-grid">
            <label className="field-label">
              Class
              <Select
                name="cohort_id"
                required
                value={classCohortId}
                onChange={(e) => setClassCohortId(e.target.value)}
              >
                {facultyClasses.map((c) => (
                  <option key={c.cohort_id} value={c.cohort_id}>
                    {c.college_name} · {c.branch} · intake {c.admission_year}
                  </option>
                ))}
              </Select>
            </label>
            <label className="field-label">
              Type
              <Select name="type">
                <option value="assignment">Assignment</option>
                <option value="exam">Exam</option>
              </Select>
            </label>
            <label className="field-label">
              Title
              <input
                name="title"
                required
                maxLength="200"
                placeholder="Assignment or exam name"
              />
            </label>
            <label className="field-label">
              Due date
              <input
                type="date"
                name="due_date"
                required
                defaultValue={localDateInputValue()}
              />
            </label>
            <label className="field-label">
              Subject
              <Select name="subject_id">
                <option value="">General class deadline</option>
                {classSubjects.map((subject) => (
                  <option key={subject.subject_id} value={subject.subject_id}>
                    {subject.subject_code} · {subject.subject_name}
                  </option>
                ))}
              </Select>
            </label>
            <label className="field-label field-span">
              Notes
              <textarea
                name="notes"
                rows="2"
                maxLength="5000"
                placeholder="Instructions or context for the class"
              />
            </label>
          </div>
          <div className="form-actions">
            <button
              className="btn btn-quiet"
              type="button"
              onClick={() => setShowClassForm(false)}
            >
              Cancel
            </button>
            <button className="btn btn-primary">Publish class deadline</button>
          </div>
        </form>
      )}
      {showProposal && crClasses.length > 0 && (
        <form
          className="panel deadline-form"
          onSubmit={async (e) => {
            if (await onPropose(e)) setShowProposal(false);
          }}
        >
          <div className="panel-header">
            <div>
              <h2>Propose an official deadline</h2>
              <p>It will remain pending until assigned faculty approves it.</p>
            </div>
          </div>
          <div className="form-grid">
            <label className="field-label">
              Class
              <Select name="cohort_id" required>
                {crClasses.map((c) => (
                  <option key={c.cohort_id} value={c.cohort_id}>
                    {c.college_name} · {c.branch} · intake {c.admission_year}
                  </option>
                ))}
              </Select>
            </label>
            <label className="field-label">
              Type
              <Select name="type">
                <option value="assignment">Assignment</option>
                <option value="exam">Exam</option>
              </Select>
            </label>
            <label className="field-label">
              Title
              <input
                name="title"
                required
                maxLength="200"
                placeholder="Assignment or exam name"
              />
            </label>
            <label className="field-label">
              Due date
              <input
                type="date"
                name="due_date"
                required
                defaultValue={localDateInputValue()}
              />
            </label>
            <label className="field-label field-span">
              Subject
              <Select name="subject_id" required defaultValue="">
                <option value="" disabled>
                  Select subject for review
                </option>
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.code} · {s.name}
                  </option>
                ))}
              </Select>
            </label>
            <label className="field-label field-span">
              Notes
              <textarea
                name="notes"
                rows="2"
                maxLength="5000"
                placeholder="Instructions or context for faculty"
              />
            </label>
          </div>
          <div className="form-actions">
            <button
              className="btn btn-quiet"
              type="button"
              onClick={() => setShowProposal(false)}
            >
              Cancel
            </button>
            <button className="btn btn-primary">Send for approval</button>
          </div>
        </form>
      )}
      {canReview && (
        <section className="panel">
          <PanelHeader
            title="Faculty review queue"
            subtitle={`${pendingProposals.length} proposal${pendingProposals.length === 1 ? "" : "s"} awaiting your review`}
          />
          {pendingProposals.length ? (
            pendingProposals.map((p) => (
              <article className="proposal-card" key={p.id}>
                <div>
                  <span className="pill">{p.type}</span>
                  <h3>{p.title}</h3>
                  <p>
                    {formatDate(p.due_date)} ·{" "}
                    {p.notes || "No additional notes"}
                  </p>
                  <small>
                    Class cohort #{p.cohort_id} · Subject #
                    {p.subject_id || "general"}
                  </small>
                </div>
                <div className="button-row">
                  <button
                    className="btn btn-primary"
                    onClick={() => onDecision(p, "approved")}
                  >
                    Approve
                  </button>
                  <button
                    className="btn btn-quiet"
                    onClick={() => onDecision(p, "rejected")}
                  >
                    Reject
                  </button>
                </div>
              </article>
            ))
          ) : (
            <EmptyState
              title="No pending proposals"
              text="New class deadline proposals from CRs will appear here."
            />
          )}
        </section>
      )}
      <section className="deadline-list-panel panel" aria-label="Deadline list">
        <div className="deadline-list-toolbar">
          <div>
            <h3>{activeFilter === "done" ? "Completed deadlines" : activeFilter === "overdue" ? "Overdue deadlines" : "Your to-do list"}</h3>
            <p>{visibleDeadlines.length} item{visibleDeadlines.length === 1 ? "" : "s"} · personal reminders stay private; shared deadlines appear after approval.</p>
          </div>
          <label className="deadline-search">
            <Search size={16} aria-hidden="true" />
            <input
              type="search"
              value={searchTerm}
              onChange={(event) => setSearchTerm(event.target.value)}
              placeholder="Search deadlines"
              aria-label="Search deadlines"
            />
          </label>
        </div>
        <div className="deadline-filter-row" aria-label="Filter deadlines">
          {[
            ["todo", "To do", pending.length],
            ["overdue", "Overdue", overdueCount],
            ["done", "Completed", done.length],
          ].map(([id, label, count]) => (
            <button
              type="button"
              key={id}
              aria-pressed={activeFilter === id}
              className={activeFilter === id ? "active" : ""}
              onClick={() => setActiveFilter(id)}
            >
              {label}<span>{count}</span>
            </button>
          ))}
        </div>
        {visibleDeadlines.length ? (
          <div className="deadline-list-rows">
            {visibleDeadlines.map((item) => (
              <DeadlineRow key={item.id} item={item} subjects={subjects} onToggle={onToggle} />
            ))}
          </div>
        ) : (
          <EmptyState
            title={searchTerm ? "No matching deadlines" : activeFilter === "done" ? "Nothing completed yet" : activeFilter === "overdue" ? "You're all caught up" : "Your list is clear"}
            text={searchTerm ? "Try another title or subject." : activeFilter === "done" ? "Completed work will show here." : activeFilter === "overdue" ? "No overdue items. Keep it that way." : "Add a personal reminder or check the calendar for upcoming class work."}
            action={!searchTerm && activeFilter === "todo" ? "Add a deadline" : undefined}
            onAction={() => setShowForm(true)}
          />
        )}
      </section>
      <section className="deadline-calendar-panel panel" id="deadline-calendar">
        <PanelHeader
          title="Deadline calendar"
          subtitle={`${pending.length} unfinished · ${done.length} completed`}
        />
        <div className="deadline-summary-strip">
          <div className={overdueCount ? "has-overdue" : ""}>
            <b>{overdueCount}</b>
            <span>Overdue</span>
          </div>
          <div>
            <b>{dueTodayCount}</b>
            <span>Due today</span>
          </div>
          <div>
            <b>{pending.length}</b>
            <span>Still to do</span>
          </div>
        </div>
        <div className="deadline-calendar-layout">
          <div className="deadline-month-view">
            <div className="deadline-month-heading">
              <div>
                <CalendarDays size={17} aria-hidden="true" />
                <b>
                  {calendarMonth.toLocaleDateString("en", {
                    month: "long",
                    year: "numeric",
                  })}
                </b>
              </div>
              <div className="deadline-month-actions">
                <button
                  type="button"
                  className="icon-button"
                  aria-label="Previous month"
                  onClick={() =>
                    setCalendarMonth(
                      new Date(
                        calendarMonth.getFullYear(),
                        calendarMonth.getMonth() - 1,
                        1,
                      ),
                    )
                  }
                >
                  <ChevronLeft size={17} />
                </button>
                <button
                  type="button"
                  className="icon-button"
                  aria-label="Next month"
                  onClick={() =>
                    setCalendarMonth(
                      new Date(
                        calendarMonth.getFullYear(),
                        calendarMonth.getMonth() + 1,
                        1,
                      ),
                    )
                  }
                >
                  <ChevronRight size={17} />
                </button>
              </div>
            </div>
            <div
              className="deadline-calendar-grid"
              role="group"
              aria-label="Deadline calendar days"
            >
              {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((day) => (
                <span className="deadline-weekday" key={day}>
                  {day}
                </span>
              ))}
              {calendarDays.map((date) => {
                const dateKey = localDateInputValue(date);
                const dayItems = deadlines.filter(
                  (item) => item.due_date === dateKey,
                );
                const sameMonth = date.getMonth() === calendarMonth.getMonth();
                return (
                  <button
                    type="button"
                    key={dateKey}
                    className={`deadline-calendar-day${sameMonth ? "" : " outside-month"}${dateKey === todayKey ? " is-today" : ""}${dateKey === selectedDate ? " is-selected" : ""}${dayItems.some((item) => !item.done && item.due_date < todayKey) ? " has-overdue" : ""}`}
                    aria-label={`${date.toLocaleDateString("en", { weekday: "long", month: "long", day: "numeric", year: "numeric" })}${dayItems.length ? `, ${dayItems.length} deadline${dayItems.length === 1 ? "" : "s"}` : ""}`}
                    aria-pressed={dateKey === selectedDate}
                    onClick={() => {
                      setSelectedDate(dateKey);
                      if (!sameMonth)
                        setCalendarMonth(
                          new Date(date.getFullYear(), date.getMonth(), 1),
                        );
                    }}
                  >
                    <span>{date.getDate()}</span>
                    {dayItems.length > 0 && <i aria-hidden="true" />}
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              className="deadline-today-button"
              onClick={() => {
                setSelectedDate(todayKey);
                setCalendarMonth(
                  new Date(now.getFullYear(), now.getMonth(), 1),
                );
              }}
            >
              Jump to today
            </button>
          </div>
          <div className="deadline-day-agenda">
            <div className="deadline-agenda-heading">
              <b>
                {selectedDate
                  ? new Date(`${selectedDate}T12:00:00`).toLocaleDateString(
                      "en",
                      { weekday: "long", month: "long", day: "numeric" },
                    )
                  : "Choose a date"}
              </b>
              {selectedDate && (
                <small>
                  {selectedDayDeadlines.length} deadline
                  {selectedDayDeadlines.length === 1 ? "" : "s"}
                </small>
              )}
            </div>
            {selectedDate && selectedDayDeadlines.length ? (
              selectedDayDeadlines.map((item) => (
                <DeadlineRow
                  key={item.id}
                  item={item}
                  subjects={subjects}
                  onToggle={onToggle}
                />
              ))
            ) : (
              <EmptyState
                title={
                  selectedDate ? "Nothing scheduled" : "Your agenda starts here"
                }
                text={
                  selectedDate
                    ? "There are no deadlines on this date."
                    : "Select a day on the calendar to see its deadlines."
                }
              />
            )}
          </div>
        </div>
      </section>
    </div>
  );
}

export function DeadlineRow({ item, subjects, onToggle }) {
  const date = item.due_date ? new Date(`${item.due_date}T12:00:00`) : null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const dueDay = date
    ? new Date(date.getFullYear(), date.getMonth(), date.getDate())
    : null;
  const days = dueDay ? Math.round((dueDay - today) / 86400000) : null;
  const subject = subjects.find(
    (s) => String(s.id) === String(item.subject_id),
  );
  const origin =
    item.source === "class" ||
    item.cohort_id != null ||
    item.source === "faculty_class" ||
    item.source === "cr_proposal"
      ? "Official class"
      : item.source === "team" ||
          item.source === "shared" ||
          item.owner_id == null
        ? "Shared"
        : "Personal";
  return (
    <div className={`deadline-row ${item.done ? "is-done" : ""}`}>
      <button
        className={item.done ? "round-check checked" : "round-check"}
        onClick={() => onToggle(item)}
        aria-label={item.done ? "Mark incomplete" : "Mark complete"}
      >
        {item.done ? "✓" : ""}
      </button>
      <div className="deadline-date">
        <small>{date ? date.toLocaleDateString("en", { month: "short" }) : "—"}</small>
        <b>{date ? date.getDate() : "—"}</b>
      </div>
      <div className="deadline-copy">
        <b>{item.title}</b>
        <small>
          {subject?.name || item.type} · {origin}
        </small>
      </div>
      <span
        className={`deadline-status ${days < 0 && !item.done ? "urgent" : days !== null && days <= 2 && !item.done ? "soon" : ""}`}
      >
        {item.done
          ? "Completed"
          : days === null
            ? "No date"
            : days < 0
            ? `${Math.abs(days)}d overdue`
            : days === 0
              ? "Today"
              : days === 1
                ? "Tomorrow"
                : `${days} days`}
      </span>
    </div>
  );
}
