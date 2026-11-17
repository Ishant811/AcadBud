import {
  ArrowRight,
  BookOpen,
  CalendarDays,
  Check,
  CircleAlert,
  FileQuestion,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import {
  PageHeader,
  Action,
  Surface,
  ProgressLine,
  BlankSlate,
} from "@/components/workspace/WorkspacePageUI.jsx";
import { courseTone } from "@/lib/coursePresentation.js";

function OverviewAction({ children, onClick, quiet = false }) {
  return (
    <button
      type="button"
      className={`overview-v2-action${quiet ? " is-quiet" : ""}`}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

function OverviewPanel({ title, eyebrow, action, children, className = "" }) {
  return (
    <section className={`overview-v2-panel ${className}`}>
      <header className="overview-v2-panel-head">
        <div>
          {eyebrow && <span>{eyebrow}</span>}
          <h2>{title}</h2>
        </div>
        {action}
      </header>
      {children}
    </section>
  );
}

function OverviewEmpty({ children }) {
  return <p className="overview-v2-empty">{children}</p>;
}
function overviewDate(value, options) {
  if (!value) return "Date not set";
  const date = new Date(`${String(value).slice(0, 10)}T12:00:00`);
  return Number.isNaN(date.getTime())
    ? "Date not set"
    : date.toLocaleDateString("en-IN", options);
}

function StudyDeadline({ item, subjects, onToggle }) {
  const date = item.due_date
    ? new Date(`${String(item.due_date).slice(0, 10)}T12:00:00`)
    : null;
  const days =
    date && !Number.isNaN(date.getTime())
      ? Math.round(
          (date.getTime() - new Date().setHours(12, 0, 0, 0)) / 86400000,
        )
      : null;
  const label =
    days === null
      ? "No date"
      : days < 0
        ? `${Math.abs(days)}d overdue`
        : days === 0
          ? "Due today"
          : days === 1
            ? "Tomorrow"
            : date.toLocaleDateString("en-IN", {
                month: "short",
                day: "numeric",
              });
  const tone =
    days !== null && days <= 1
      ? "urgent"
      : days !== null && days <= 3
        ? "soon"
        : "";
  const subject = subjects.find(
    (row) => String(row.id) === String(item.subject_id),
  );
  return (
    <article className="overview-v2-deadline">
      <div className={`overview-v2-date ${tone}`}>
        <b>{date && !Number.isNaN(date.getTime()) ? date.getDate() : "–"}</b>
        <span>
          {date && !Number.isNaN(date.getTime())
            ? date.toLocaleDateString("en-IN", { month: "short" })
            : "DATE"}
        </span>
      </div>
      <div className="overview-v2-row-copy">
        <b>{item.title}</b>
        <small>{subject?.name || item.type || "Personal reminder"}</small>
      </div>
      <span className={`overview-v2-deadline-state ${tone}`}>{label}</span>
      <button
        type="button"
        className={`overview-v2-check${item.done ? " is-done" : ""}`}
        onClick={() => onToggle(item)}
        aria-label={`Mark ${item.title} ${item.done ? "incomplete" : "complete"}`}
        title={item.done ? "Mark incomplete" : "Mark complete"}
      >
        {item.done && <Check size={13} />}
      </button>
    </article>
  );
}

export default function StudentOverview({ data, actions }) {
  const {
    today,
    context,
    noClass,
    overall,
    topicDone,
    topicTotal,
    topicSummaryKnown,
    progressLoading,
    dashboardLoading,
    progressError,
    dashboardError,
    progressSubjects,
    dashboardProgressSummary,
    due,
    deadlinesLoading,
    deadlinesError,
    sessions,
    studyPlanLoading,
    studyPlanError,
    subjects,
    catalogueLoading,
    catalogueError,
    suggestedTopic,
    suggestedSubject,
    allSyllabusTopicsComplete,
    practiceAnalytics,
    practiceActivity,
    practiceActivityMax,
    verifiedAccuracy,
    verifiedGradedAttempts,
    currentFrequency,
    announcements,
    announcementsLoading,
    announcementsError,
    officialDeadlinesUnavailable,
    practiceSummaryError,
    practiceSummaryLoading,
    staleNotices,
    officialDeadlinesError,
  } = data;
  const {
    setPage,
    retryDashboard,
    retryCatalogue,
    loadProgress,
    retryDeadlines,
    retryPlan,
    retryPracticeSummary,
    retryAnnouncements,
    retryFrequency,
    toggleDeadline,
  } = actions;
  const firstScoped = context?.classes?.[0];
  const nextTopicTitle =
    suggestedTopic?.name ||
    (allSyllabusTopicsComplete
      ? "All listed topics covered"
      : suggestedSubject?.name || "Choose a subject to begin");
  const practiceHasData = practiceAnalytics?.status === "available";

  return (
    <div
      className="fresh-workspace ab-overview"
      data-workspace="student-dashboard"
    >
      <PageHeader
        page="home"
        eyebrow={today}
        title="Your learning overview"
        description="Your subjects, next study session, and upcoming work."
        actions={
          <Action variant="outline" onClick={() => setPage("planner")}>
            <CalendarDays size={15} /> Plan a session
          </Action>
        }
      />
      {staleNotices}
      {(dashboardError ||
        catalogueError ||
        progressError ||
        deadlinesError ||
        studyPlanError ||
        announcementsError ||
        officialDeadlinesUnavailable) && (
        <div className="fresh-message is-error" role="status">
          <CircleAlert size={16} />
          <span>
            {officialDeadlinesError ||
              "Some information could not be refreshed. Unconfirmed progress is shown as unavailable."}
          </span>
          <Action
            variant="quiet"
            onClick={() => {
              void Promise.allSettled([
                retryDashboard(),
                retryCatalogue(),
                loadProgress?.(),
                retryDeadlines(),
                retryPlan(),
                retryAnnouncements(),
              ]);
            }}
          >
            Retry refresh <RefreshCw size={13} />
          </Action>
        </div>
      )}
      {noClass && (
        <div className="fresh-message">
          <ShieldCheck size={16} />
          <span>
            Your catalogue is available. Class resources appear after membership
            is approved.
          </span>
          <Action variant="quiet" onClick={() => setPage("settings")}>
            Study context <ArrowRight size={14} />
          </Action>
        </div>
      )}
      <div className="ab-dashboard-grid">
        <div className="ab-learning-column">
          <section className="ab-resume" aria-labelledby="resume-title">
            <div className="ab-resume-top">
              <span>
                <BookOpen size={15} /> Continue studying
              </span>
              <small>
                {firstScoped?.branch ||
                  context?.student_selection?.branch ||
                  "Your coursework"}
              </small>
            </div>
            <div className="ab-resume-content">
              <div>
                <span className="ab-resume-subject">
                  {suggestedTopic?.subject_name ||
                    suggestedSubject?.name ||
                    "Your syllabus"}
                </span>
                <h2 id="resume-title">{nextTopicTitle}</h2>
                <p>
                  {suggestedTopic
                    ? `${suggestedTopic.unit_title || "Course topic"}. Open the topic to review its study options and track completion.`
                    : allSyllabusTopicsComplete
                      ? "Your listed topics are complete. Revisit your syllabus or practise questions to review."
                      : "Choose a subject from your syllabus to start studying."}
                </p>
                <div className="fresh-button-group">
                  <Action
                    onClick={() =>
                      setPage("subjects", {
                        subject_id:
                          suggestedTopic?.subject_id ??
                          suggestedSubject?.id ??
                          null,
                        topic_id: suggestedTopic?.id ?? null,
                      })
                    }
                  >
                    {suggestedTopic ? "Continue topic" : "Open syllabus"}
                    <ArrowRight size={15} />
                  </Action>
                  {suggestedTopic && (
                    <Action
                      variant="quiet"
                      onClick={() =>
                        setPage("papers", {
                          subject_id: suggestedTopic.subject_id,
                          topic_id: suggestedTopic.id,
                        })
                      }
                    >
                      Practise questions <ArrowRight size={14} />
                    </Action>
                  )}
                </div>
              </div>
              <div className="ab-resume-art" aria-hidden="true">
                <span>STUDY FOCUS</span>
                <BookOpen size={58} strokeWidth={1} />
                <small>Unit by unit.</small>
              </div>
            </div>
            <div className="ab-resume-footer">
              <span>
                {topicSummaryKnown
                  ? `${topicDone} of ${topicTotal} topics complete`
                  : progressLoading || dashboardLoading
                    ? "Loading progress…"
                    : "Progress unavailable"}
              </span>
              {overall != null && (
                <>
                  <ProgressLine
                    value={overall}
                    label="Overall syllabus completion"
                  />
                  <b>{overall}%</b>
                </>
              )}
            </div>
          </section>
          <section>
            <div className="ab-section-heading">
              <div>
                <h2>
                  My subjects{" "}
                  <span>{catalogueLoading ? "…" : subjects.length}</span>
                </h2>
                <p>Open a subject to explore its units and topics.</p>
              </div>
              <Action variant="quiet" onClick={() => setPage("subjects")}>
                View syllabus <ArrowRight size={14} />
              </Action>
            </div>
            {progressSubjects.length ? (
              <div className="ab-course-grid">
                {progressSubjects.map((subject, index) => (
                  <button
                    type="button"
                    className={`ab-course-card tone-${courseTone(subject)}`}
                    key={subject.id ?? subject.name}
                    onClick={() =>
                      setPage("subjects", {
                        subject_id: subject.id,
                        topic_id: null,
                      })
                    }
                  >
                    <div className="ab-course-top">
                      <span className="ab-course-symbol">
                        <BookOpen size={21} />
                      </span>
                      <small>{subject.code || `0${index + 1}`}</small>
                    </div>
                    <h3>{subject.name}</h3>
                    <p>
                      {subject.total == null
                        ? "Progress unavailable"
                        : subject.total
                          ? `${subject.done ?? "Not confirmed"} of ${subject.total} topics complete`
                          : "No topics published"}
                    </p>
                    {subject.percent != null && subject.total > 0 && (
                      <ProgressLine
                        value={subject.percent}
                        label={`${subject.name} completion`}
                      />
                    )}
                    <div className="ab-course-bottom">
                      <span>Open subject</span>
                      <ArrowRight size={14} />
                    </div>
                  </button>
                ))}
              </div>
            ) : (
              <Surface>
                <BlankSlate
                  title={
                    catalogueLoading
                      ? "Loading your subjects"
                      : catalogueError
                        ? "Subjects unavailable"
                        : "No subjects selected"
                  }
                  body={
                    catalogueError
                      ? "Retry loading your subject catalogue."
                      : "Choose your subjects in the syllabus page."
                  }
                  action={
                    <Action
                      variant="outline"
                      onClick={() =>
                        catalogueError ? retryCatalogue() : setPage("subjects")
                      }
                    >
                      {catalogueError ? "Retry catalogue" : "Choose subjects"}
                    </Action>
                  }
                />
              </Surface>
            )}
          </section>
          <div className="ab-practice-banner">
            <span>
              <FileQuestion size={24} />
            </span>
            <div>
              <h2>Ready to practise?</h2>
              <p>Work through questions mapped to your course topics.</p>
            </div>
            <Action variant="outline" onClick={() => setPage("papers")}>
              Open question bank <ArrowRight size={14} />
            </Action>
          </div>
          <OverviewPanel
            title="Practice activity"
            eyebrow="Your learning record"
            action={
              <OverviewAction quiet onClick={() => setPage("papers")}>
                Practise <ArrowRight size={14} />
              </OverviewAction>
            }
          >
            {practiceSummaryLoading && !practiceAnalytics ? (
              <OverviewEmpty>Loading activity…</OverviewEmpty>
            ) : practiceHasData ? (
              <>
                <div className="ab-practice-metrics">
                  <div>
                    <strong>{practiceAnalytics.total_attempts}</strong>
                    <span>Saved attempts</span>
                  </div>
                  <div>
                    <strong>{practiceAnalytics.unique_questions}</strong>
                    <span>Questions practised</span>
                  </div>
                  <div>
                    <strong>
                      {verifiedAccuracy == null
                        ? "Unavailable"
                        : `${verifiedAccuracy}%`}
                    </strong>
                    <span>Verified accuracy</span>
                  </div>
                </div>
                <div
                  className="ab-activity-bars"
                  role="img"
                  aria-label={`Daily practice attempts over ${practiceActivity.length} days`}
                >
                  {practiceActivity.map((item) => (
                    <span
                      key={item.day}
                      title={`${item.day}: ${item.count} attempts`}
                      style={{
                        "--activity-height": `${Math.max(5, (Number(item.count) / practiceActivityMax) * 100)}%`,
                      }}
                    />
                  ))}
                </div>
                <p className="fresh-muted-note">
                  Accuracy uses {verifiedGradedAttempts} attempts with verified
                  outcomes.
                </p>
              </>
            ) : (
              <OverviewEmpty>
                {practiceSummaryError ? (
                  <>
                    Activity unavailable.{" "}
                    <button onClick={() => retryPracticeSummary?.()}>
                      Retry
                    </button>
                  </>
                ) : (
                  "Submit a practice attempt to start your activity history."
                )}
              </OverviewEmpty>
            )}
          </OverviewPanel>
          <OverviewPanel
            title="Topics in past papers"
            eyebrow="Verified paper coverage"
            action={
              <OverviewAction quiet onClick={() => setPage("papers")}>
                Browse questions <ArrowRight size={14} />
              </OverviewAction>
            }
          >
            {currentFrequency.loading ? (
              <OverviewEmpty>Loading paper coverage…</OverviewEmpty>
            ) : currentFrequency.failed === currentFrequency.requested &&
              currentFrequency.requested > 0 ? (
              <OverviewEmpty>
                Paper data unavailable.{" "}
                <button onClick={retryFrequency}>Retry</button>
              </OverviewEmpty>
            ) : currentFrequency.topics.length ? (
              <div className="ab-paper-topics">
                {currentFrequency.topics.map((topic) => (
                  <button
                    key={`${topic.subject_id}-${topic.topic_id}`}
                    onClick={() =>
                      setPage("papers", {
                        subject_id: topic.subject_id,
                        topic_id: topic.topic_id,
                      })
                    }
                  >
                    <span>
                      <b>{topic.name}</b>
                      <small>{topic.subject_name}</small>
                    </span>
                    <span>
                      {topic.papers_with_topic} / {topic.total} papers
                    </span>
                    <ArrowRight size={14} />
                  </button>
                ))}
              </div>
            ) : (
              <OverviewEmpty>No verified frequency data yet.</OverviewEmpty>
            )}
          </OverviewPanel>
        </div>
        <aside className="ab-agenda-column">
          <OverviewPanel
            title="Study plan"
            action={
              <OverviewAction quiet onClick={() => setPage("planner")}>
                <Plus size={15} /> Plan
              </OverviewAction>
            }
          >
            {studyPlanLoading && !sessions.length ? (
              <OverviewEmpty>Loading sessions…</OverviewEmpty>
            ) : studyPlanError && !sessions.length ? (
              <OverviewEmpty>
                Sessions unavailable.{" "}
                <button onClick={() => retryPlan()}>Retry</button>
              </OverviewEmpty>
            ) : sessions.length ? (
              <div className="ab-agenda-list">
                {sessions.slice(0, 4).map((item) => (
                  <button key={item.id} onClick={() => setPage("planner")}>
                    <span className="ab-agenda-dot" />
                    <span>
                      <small>
                        {overviewDate(item.scheduled_for, {
                          weekday: "short",
                          day: "numeric",
                          month: "short",
                        })}
                      </small>
                      <b>{item.title}</b>
                      <small>
                        {item.duration_minutes
                          ? `${item.duration_minutes} min`
                          : "Planned study"}
                      </small>
                    </span>
                    <ArrowRight size={14} />
                  </button>
                ))}
              </div>
            ) : (
              <BlankSlate
                icon={CalendarDays}
                title="Plan your next session"
                body="Set aside time for a topic or revision."
                action={
                  <Action variant="quiet" onClick={() => setPage("planner")}>
                    Add a session <Plus size={14} />
                  </Action>
                }
              />
            )}
          </OverviewPanel>
          <OverviewPanel
            title="Upcoming work"
            action={
              <OverviewAction quiet onClick={() => setPage("deadlines")}>
                View all
              </OverviewAction>
            }
          >
            {deadlinesLoading && !due.length ? (
              <OverviewEmpty>Loading deadlines…</OverviewEmpty>
            ) : deadlinesError && !due.length ? (
              <OverviewEmpty>
                Deadlines unavailable.{" "}
                <button onClick={() => retryDeadlines()}>Retry</button>
              </OverviewEmpty>
            ) : due.length ? (
              due
                .slice(0, 4)
                .map((item) => (
                  <StudyDeadline
                    key={item.id}
                    item={item}
                    subjects={subjects}
                    onToggle={toggleDeadline}
                  />
                ))
            ) : (
              <OverviewEmpty>No open deadlines.</OverviewEmpty>
            )}
          </OverviewPanel>
          <OverviewPanel title="Course progress">
            <div className="ab-progress-total">
              <strong>{overall == null ? "Unavailable" : `${overall}%`}</strong>
              <span>
                {topicSummaryKnown
                  ? `${topicDone} of ${topicTotal} topics`
                  : "Confirmed progress not available"}
              </span>
            </div>
            {overall != null && <ProgressLine value={overall} />}
            {dashboardProgressSummary.status === "known" && (
              <p className="fresh-muted-note">
                Based on topic completion across your subjects.
              </p>
            )}
          </OverviewPanel>
          <OverviewPanel
            title="Class updates"
            action={
              <OverviewAction quiet onClick={() => setPage("announcements")}>
                View all
              </OverviewAction>
            }
          >
            {announcementsLoading ? (
              <OverviewEmpty>Loading updates…</OverviewEmpty>
            ) : announcementsError ? (
              <OverviewEmpty>
                Updates unavailable.{" "}
                <button onClick={() => retryAnnouncements()}>Retry</button>
              </OverviewEmpty>
            ) : announcements.length ? (
              <div className="ab-update-list">
                {announcements.slice(0, 3).map((item) => (
                  <button
                    key={item.id}
                    onClick={() => setPage("announcements")}
                  >
                    <small>
                      {overviewDate(item.published_at || item.created_at, {
                        day: "numeric",
                        month: "short",
                      })}
                    </small>
                    <b>{item.title}</b>
                  </button>
                ))}
              </div>
            ) : (
              <OverviewEmpty>No published class updates.</OverviewEmpty>
            )}
          </OverviewPanel>
          <button className="ab-assistant-entry" onClick={() => setPage("ai")}>
            <Sparkles size={22} />
            <span>
              <b>Study assistant</b>
              <small>Work through a concept</small>
            </span>
            <ArrowRight size={15} />
          </button>
        </aside>
      </div>
    </div>
  );
}
