import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  BookMarked,
  BookOpen,
  CalendarClock,
  CalendarDays,
  Check,
  ChevronRight,
  FileQuestion,
  ListTodo,
  Sparkles,
  Target,
  Zap,
} from "lucide-react";
import {
  EmptyState,
  PanelHeader,
  StatCard,
} from "../../components/shared/Primitives.jsx";
import Button from "../../components/ui/Button.jsx";

function formatDate(
  value,
  options = { weekday: "short", month: "short", day: "numeric" },
) {
  if (!value) return "Date not set";
  const date = new Date(`${String(value).slice(0, 10)}T12:00:00`);
  return Number.isNaN(date.getTime())
    ? String(value)
    : date.toLocaleDateString("en-IN", options);
}

function dayDifference(value) {
  if (!value) return null;
  const due = new Date(`${String(value).slice(0, 10)}T12:00:00`);
  if (Number.isNaN(due.getTime())) return null;
  const today = new Date();
  today.setHours(12, 0, 0, 0);
  return Math.round((due.getTime() - today.getTime()) / 86400000);
}

function deadlineState(item) {
  const days = dayDifference(item.due_date);
  if (days === null) return { label: "Date not set", tone: "neutral" };
  if (days < 0) return { label: `${Math.abs(days)}d overdue`, tone: "danger" };
  if (days === 0) return { label: "Due today", tone: "danger" };
  if (days === 1) return { label: "Due tomorrow", tone: "warning" };
  if (days <= 3) return { label: `Due in ${days} days`, tone: "warning" };
  return { label: formatDate(item.due_date), tone: "neutral" };
}

function formatFrequency(topic) {
  const total = Number(topic.total_papers) || 0;
  const count = Number(topic.papers_with_topic) || 0;
  if (!total) return "No official paper data";
  return `Asked in ${count} of ${total} papers`;
}

export default function HomePage({
  user,
  context,
  subjects,
  dashboard,
  progress,
  versionedSyllabus,
  deadlines,
  studyPlan,
  onNavigate,
  onToggleDeadline,
  loadDashboardFrequency,
}) {
  const [pyqState, setPyqState] = useState({ key: "", insights: [] });

  const scopedSubjects = versionedSyllabus?.subjects;
  const doneTopicIds = new Set(
    progress.filter((item) => item.done).map((item) => String(item.topic_id)),
  );
  const progressSubjects = scopedSubjects
    ? scopedSubjects.map((subject) => {
        const topicIds = (subject.units || []).flatMap((unit) =>
          (unit.topics || []).map((topic) => String(topic.id)),
        );
        const topicsDone = topicIds.filter((id) => doneTopicIds.has(id)).length;
        return {
          subject_id: subject.id,
          name: subject.name,
          code: subject.code,
          topics_total: topicIds.length,
          topics_done: topicsDone,
          percent: topicIds.length
            ? Math.round((topicsDone / topicIds.length) * 100)
            : 0,
        };
      })
    : dashboard?.subjects || [];

  const progressTopicsTotal = progressSubjects.reduce(
    (total, subject) => total + (Number(subject.topics_total) || 0),
    0,
  );
  const progressTopicsDone = progressSubjects.reduce(
    (total, subject) => total + (Number(subject.topics_done) || 0),
    0,
  );
  const overallProgress = progressTopicsTotal
    ? Math.round((progressTopicsDone / progressTopicsTotal) * 100)
    : scopedSubjects
      ? 0
      : dashboard?.overall_percent;

  const pending = deadlines
    .filter((item) => !item.done)
    .sort((a, b) => {
      if (!a.due_date && !b.due_date) return 0;
      if (!a.due_date) return 1;
      if (!b.due_date) return -1;
      const aDays = dayDifference(a.due_date);
      const bDays = dayDifference(b.due_date);
      if (aDays === null && bDays === null) return 0;
      if (aDays === null) return 1;
      if (bDays === null) return -1;
      if (aDays < 0 && bDays >= 0) return -1;
      if (bDays < 0 && aDays >= 0) return 1;
      if (aDays < 0 && bDays < 0) return bDays - aDays;
      return aDays - bDays;
    });
  const urgentDeadlines = pending.slice(0, 4);
  const nextItems = studyPlan
    .filter((item) => item.status === "planned")
    .sort((a, b) => {
      if (!a.scheduled_for && !b.scheduled_for) return 0;
      if (!a.scheduled_for) return 1;
      if (!b.scheduled_for) return -1;
      return String(a.scheduled_for).localeCompare(String(b.scheduled_for));
    })
    .slice(0, 3);

  const firstName = user?.email?.split("@")[0] || "there";
  const firstNameFormatted =
    firstName.charAt(0).toUpperCase() + firstName.slice(1);
  const today = new Date().toLocaleDateString("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
  const featuredDeadline = pending[0] || null;
  const featuredSubject = featuredDeadline
    ? subjects.find(
        (item) => String(item.id) === String(featuredDeadline.subject_id),
      )
    : null;
  const featuredDays = featuredDeadline
    ? dayDifference(featuredDeadline.due_date)
    : null;
  const dashboardHeadline = !featuredDeadline
    ? "A little progress goes a long way."
    : featuredDays === 0
      ? "One thing due today."
      : featuredDays === 1
        ? "One thing due tomorrow."
        : featuredDays === null
          ? "Keep your next deadline in view."
          : featuredDays < 0
            ? "One deadline needs your attention."
            : `Your next deadline is in ${featuredDays} days.`;
  const dashboardSubjects = useMemo(() => subjects.slice(0, 8), [subjects]);
  const subjectKey = dashboardSubjects
    .map((subject) => String(subject.id))
    .join(",");
  const hasSubjects = subjects.length > 0;
  const pyqInsights = pyqState.key === subjectKey ? pyqState.insights : [];
  const pyqLoading = Boolean(
    hasSubjects && loadDashboardFrequency && pyqState.key !== subjectKey,
  );

  useEffect(() => {
    if (!hasSubjects || !loadDashboardFrequency) return undefined;

    let cancelled = false;
    Promise.allSettled(
      dashboardSubjects.map(async (subject) => ({
        subject,
        frequency: await loadDashboardFrequency(subject.id),
      })),
    ).then((results) => {
      if (cancelled) return;
      const topics = [];
      results.forEach((result) => {
        if (result.status !== "fulfilled") return;
        const { subject, frequency } = result.value;
        const totalPapers = Number(frequency?.total_papers) || 0;
        if (!totalPapers) return;
        (frequency.topics || []).forEach((topic) => {
          const papersWithTopic = Number(topic.papers_with_topic) || 0;
          if (!papersWithTopic) return;
          topics.push({
            ...topic,
            subject_id: subject.id,
            subject_name: subject.name,
            total_papers: totalPapers,
            frequency_ratio: papersWithTopic / totalPapers,
          });
        });
      });
      topics.sort(
        (a, b) =>
          b.frequency_ratio - a.frequency_ratio ||
          b.papers_with_topic - a.papers_with_topic ||
          b.question_count - a.question_count ||
          a.name.localeCompare(b.name),
      );
      setPyqState({ key: subjectKey, insights: topics.slice(0, 4) });
    });

    return () => {
      cancelled = true;
    };
  }, [dashboardSubjects, hasSubjects, subjectKey, loadDashboardFrequency]);

  return (
    <div className="after-dark-dashboard">
      <div className="ad-dashboard-heading">
        <p>{today}</p>
        <h1>{dashboardHeadline}</h1>
      </div>
      <section className="ad-welcome" aria-labelledby="dashboard-welcome-title">
        <div className="ad-welcome-copy">
          <span className="ad-eyebrow" id="dashboard-welcome-title">
            {featuredDeadline
              ? "NEXT DEADLINE"
              : `GOOD TO SEE YOU, ${firstNameFormatted}`}
          </span>
          <h2>{featuredDeadline?.title || "You're all caught up."}</h2>
          <p className="ad-welcome-description">
            {featuredDeadline
              ? `${featuredSubject?.name || featuredDeadline.type || "Personal deadline"} · ${formatDate(featuredDeadline.due_date, { weekday: "long", day: "numeric", month: "long" })}`
              : context?.classes?.[0]
                ? `${context.classes[0].college_name} · ${context.classes[0].branch}`
                : "Your syllabus, practice and personal study tools are ready when you are."}
          </p>
          <div className="ad-welcome-actions">
            {featuredDeadline ? (
              <>
                <Button
                  variant="accent"
                  size="lg"
                  onClick={() => onToggleDeadline(featuredDeadline)}
                  aria-label={`Mark ${featuredDeadline.title} as done`}
                >
                  Mark as done <Check size={16} aria-hidden="true" />
                </Button>
                <Button
                  variant="ghost"
                  size="lg"
                  onClick={() => onNavigate("deadlines")}
                >
                  All deadlines <ArrowRight size={16} aria-hidden="true" />
                </Button>
              </>
            ) : (
              <>
                <Button
                  variant="accent"
                  size="lg"
                  onClick={() => onNavigate("subjects")}
                >
                  Continue learning <ArrowRight size={16} aria-hidden="true" />
                </Button>
                <Button
                  variant="ghost"
                  size="lg"
                  onClick={() => onNavigate("planner")}
                >
                  View my plan <ArrowUpRight size={16} aria-hidden="true" />
                </Button>
              </>
            )}
          </div>
        </div>
        <div
          className="ad-deadline-countdown"
          aria-label={
            !featuredDeadline
              ? "No upcoming deadlines"
              : featuredDays === null
                ? "No deadline date"
                : featuredDays < 0
                  ? `${Math.abs(featuredDays)} days overdue`
                  : featuredDays === 0
                    ? "Due today"
                    : `${featuredDays} ${featuredDays === 1 ? "day" : "days"} left`
          }
        >
          {featuredDeadline && featuredDays !== null ? (
            <>
              <strong>{Math.abs(featuredDays)}</strong>
              <span>
                {featuredDays < 0
                  ? "days overdue"
                  : featuredDays === 0
                    ? "due today"
                    : featuredDays === 1
                      ? "day left"
                      : "days left"}
              </span>
            </>
          ) : (
            <>
              <strong>{featuredDeadline ? "—" : "✓"}</strong>
              <span>{featuredDeadline ? "date not set" : "all clear"}</span>
            </>
          )}
        </div>
      </section>

      {!context?.classes?.length && !context?.faculty_assignments?.length && (
        <div className="ad-access-notice">
          <span className="ad-access-icon">
            <Sparkles size={17} />
          </span>
          <div>
            <b>
              {context?.student_selection?.access_request_status === "pending"
                ? "Class access is under review"
                : "Your learning space is open"}
            </b>
            <p>
              {context?.student_selection?.college_name
                ? `${context.student_selection.college_name} resources and personal study tools are available now. Class announcements and shared deadlines appear after your access request is approved.`
                : "Browse the general academic catalogue and use personal study tools. You can add a college and cohort from your account settings whenever you are ready."}
            </p>
          </div>
        </div>
      )}

      <section className="ad-overview-section" aria-label="Study overview">
        <div className="ad-section-heading">
          <div>
            <span className="ad-eyebrow">AT A GLANCE</span>
            <h2>Your study overview</h2>
          </div>
          <span className="ad-section-caption">Small steps add up.</span>
        </div>
        <div className="stats-grid ad-stats-grid">
          <StatCard
            icon={<BookOpen size={18} />}
            label="Subjects"
            value={subjects.length}
            note="Available to explore"
          />
          <StatCard
            icon={<CalendarClock size={18} />}
            label="Open deadlines"
            value={pending.length}
            note="Across your lists"
          />
          <StatCard
            icon={<CalendarDays size={18} />}
            label="Planned sessions"
            value={nextItems.length}
            note="Ready when you are"
          />
          <StatCard
            icon={<Target size={18} />}
            label="Syllabus complete"
            value={overallProgress != null ? `${overallProgress}%` : "—"}
            note={
              scopedSubjects
                ? "Your selected class syllabus"
                : "Across available subjects"
            }
          />
        </div>
      </section>

      <div className="ad-action-grid">
        <section className="ad-panel ad-deadlines-panel">
          <PanelHeader
            title="Coming up"
            subtitle="The next things to keep in view."
            action="All deadlines"
            onAction={() => onNavigate("deadlines")}
          />
          {urgentDeadlines.length ? (
            <div className="ad-deadline-list">
              {urgentDeadlines.map((item) => {
                const state = deadlineState(item);
                const subject = subjects.find(
                  (entry) => String(entry.id) === String(item.subject_id),
                );
                const statusIcon =
                  state.tone === "danger" ? (
                    <AlertTriangle size={15} />
                  ) : (
                    <CalendarClock size={15} />
                  );
                return (
                  <article className="ad-deadline-card" key={item.id}>
                    <div className="ad-deadline-date" aria-hidden="true">
                      <span>
                        {item.due_date
                          ? formatDate(item.due_date, { month: "short" })
                          : "—"}
                      </span>
                      <b>
                        {item.due_date
                          ? new Date(
                              `${String(item.due_date).slice(0, 10)}T12:00:00`,
                            ).getDate()
                          : "—"}
                      </b>
                    </div>
                    <div className="ad-deadline-copy">
                      <b>{item.title}</b>
                      <span>
                        {subject?.name || item.type || "Personal deadline"}
                      </span>
                      <span className={`ad-status-chip ${state.tone}`}>
                        {statusIcon}
                        {state.label}
                      </span>
                    </div>
                    <button
                      type="button"
                      className="ad-complete-button"
                      onClick={() => onToggleDeadline(item)}
                      title="Mark complete"
                      aria-label={`Mark ${item.title} complete`}
                    >
                      <Check size={17} />
                    </button>
                  </article>
                );
              })}
            </div>
          ) : (
            <EmptyState
              title="You're clear for now"
              text="Add a personal deadline whenever something needs your attention."
              action="Add a deadline"
              onAction={() => onNavigate("deadlines")}
            />
          )}
        </section>

        <section className="ad-panel ad-planner-panel">
          <PanelHeader
            title="Study planner"
            subtitle="A small plan makes it easier to start."
            action="Open planner"
            onAction={() => onNavigate("planner")}
          />
          {nextItems.length ? (
            <div className="ad-session-list">
              {nextItems.map((item, index) => (
                <article className="ad-session-card" key={item.id}>
                  <div className={`ad-session-marker marker-${index + 1}`}>
                    <ListTodo size={18} />
                  </div>
                  <div className="ad-session-copy">
                    <b>{item.title}</b>
                    <span>
                      <CalendarDays size={13} />{" "}
                      {formatDate(item.scheduled_for)}
                    </span>
                  </div>
                  <span className="ad-session-duration">
                    {item.duration_minutes
                      ? `${item.duration_minutes} min`
                      : item.priority === 1
                        ? "High"
                        : item.priority === 2
                          ? "Medium"
                          : "Planned"}
                  </span>
                </article>
              ))}
            </div>
          ) : (
            <EmptyState
              title="Your planner is open"
              text="Create a study session or generate a plan from your syllabus."
              action="Build my plan"
              onAction={() => onNavigate("planner")}
            />
          )}
        </section>
      </div>

      <section
        className="ad-syllabus-progress"
        aria-labelledby="ad-syllabus-progress-title"
      >
        <h2 id="ad-syllabus-progress-title">Syllabus progress</h2>
        {subjects.length ? (
          <div className="ad-syllabus-progress-grid">
            {subjects.slice(0, 4).map((subject) => {
              const subjectProgress =
                progressSubjects.find(
                  (entry) => String(entry.subject_id) === String(subject.id),
                ) ||
                progressSubjects.find((entry) => entry.name === subject.name);
              const percent = Math.max(
                0,
                Math.min(100, Number(subjectProgress?.percent) || 0),
              );
              return (
                <button
                  type="button"
                  className="ad-syllabus-progress-card"
                  key={subject.id}
                  onClick={() =>
                    onNavigate("subjects", {
                      subject_id: String(subject.id),
                      topic_id: null,
                    })
                  }
                  aria-label={`${subject.name}: ${percent}% syllabus complete. Open syllabus.`}
                >
                  <span className="ad-syllabus-progress-name">
                    {subject.name}
                  </span>
                  {subject.code && (
                    <span className="ad-syllabus-progress-code">
                      {subject.code}
                    </span>
                  )}
                  <span
                    className="ad-syllabus-progress-value"
                    aria-hidden="true"
                  >
                    {percent}
                    <small>%</small>
                  </span>
                  <div
                    className="ad-syllabus-progress-track"
                    role="progressbar"
                    aria-label={`${subject.name} syllabus progress`}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={percent}
                  >
                    <span
                      style={{
                        width: `${percent}%`,
                      }}
                    />
                  </div>
                </button>
              );
            })}
          </div>
        ) : (
          <EmptyState
            title="Your subjects will appear here"
            text="Once your academic catalogue is available, you can open a subject and work through it topic by topic."
            action="Open subjects"
            onAction={() => onNavigate("subjects")}
          />
        )}
      </section>

      <section className="ad-pyq-section">
        <PanelHeader
          title="Topics worth revisiting"
          subtitle="For the featured subjects, based on official PYQs available in AcadBud."
          action="Explore PYQs"
          onAction={() => onNavigate("papers")}
        />
        {pyqLoading ? (
          <div className="ad-pyq-loading" role="status">
            <span className="ad-loading-dot" /> Checking official paper
            frequency…
          </div>
        ) : pyqInsights.length ? (
          <div className="ad-pyq-grid">
            {pyqInsights.map((topic) => (
              <button
                type="button"
                className="ad-pyq-card"
                key={`${topic.subject_id}-${topic.topic_id}`}
                onClick={() =>
                  onNavigate("papers", {
                    subject_id: String(topic.subject_id),
                    topic_id: String(topic.topic_id),
                  })
                }
              >
                <div className="ad-pyq-card-top">
                  <span className="ad-pyq-icon">
                    <FileQuestion size={18} />
                  </span>
                  <span className="ad-pyq-frequency">
                    <Zap size={13} /> {formatFrequency(topic)}
                  </span>
                </div>
                <b>{topic.name}</b>
                <span className="ad-pyq-subject">{topic.subject_name}</span>
                <span className="ad-pyq-card-link">
                  Practise topic <ChevronRight size={15} />
                </span>
              </button>
            ))}
          </div>
        ) : (
          <div className="ad-pyq-empty">
            <span className="ad-pyq-empty-icon">
              <FileQuestion size={21} />
            </span>
            <div>
              <b>No verified frequency insights yet</b>
              <p>
                Once official previous-year papers are available for your
                subjects, the most frequently asked topics will appear here.
              </p>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => onNavigate("papers")}
            >
              Browse PYQs <ArrowRight size={14} />
            </Button>
          </div>
        )}
      </section>

      <div className="ad-quick-actions" aria-label="Quick actions">
        <button type="button" onClick={() => onNavigate("subjects")}>
          <BookMarked size={17} /> Browse syllabus <ArrowRight size={15} />
        </button>
        <button type="button" onClick={() => onNavigate("papers")}>
          <FileQuestion size={17} /> Practise PYQs <ArrowRight size={15} />
        </button>
        <button type="button" onClick={() => onNavigate("deadlines")}>
          <CalendarClock size={17} /> Manage deadlines <ArrowRight size={15} />
        </button>
      </div>
    </div>
  );
}
