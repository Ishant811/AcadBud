import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  CalendarClock,
  CalendarDays,
  CircleAlert,
  FileQuestion,
  Landmark,
  Layers3,
  MessageSquareText,
  Plus,
  RefreshCw,
  ShieldCheck,
  Users,
} from "lucide-react";
import { WorkspaceLoading } from "@/components/ui/WorkspacePrimitives.jsx";
import {
  PageHeader,
  Action,
  Surface,
  Eyebrow,
  Metric,
  BlankSlate,
  StaleDataNotices,
  Tag,
} from "@/components/workspace/WorkspacePageUI.jsx";
import DeadlineLine from "@/components/workspace/DeadlineLine.jsx";
import { daysAway } from "@/features/planning/planningDates.js";
import { percent } from "@/lib/coursePresentation.js";
import { summarizeSubjectProgress } from "./progressSummary.js";
import CollegeAdminPage from "@/features/admin/CollegeAdminPage.jsx";
import StudentOverview from "./StudentOverview.jsx";
import ContentWorkflow from "./ContentWorkflow.jsx";
import { useDashboardFrequency } from "./useDashboardFrequency.js";

function firstName(user) {
  const s = String(user?.email || "student")
    .split("@")[0]
    .replace(/[._-]+/g, " ");
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : "student";
}

function StudentDashboard({ w }) {
  const {
    context,
    user,
    subjects,
    dashboard,
    dashboardLoading,
    dashboardError,
    dashboardStale,
    retryDashboard,
    progress = [],
    progressLoading,
    progressError,
    progressStale,
    loadProgress,
    catalogueLoading,
    catalogueError,
    catalogueStale,
    retryCatalogue,
    versionedSyllabus,
    deadlines = [],
    deadlinesLoading,
    deadlinesError,
    deadlinesStale,
    retryDeadlines,
    officialDeadlinesUnavailable,
    officialDeadlinesError,
    studyPlan = [],
    studyPlanLoading,
    studyPlanError,
    studyPlanStale,
    retryPlan,
    announcements = [],
    announcementsLoading,
    announcementsError,
    announcementsStale,
    retryAnnouncements,
    setPage,
    toggleDeadline,
    loadDashboardFrequency,
  } = w;
  const isPlatformAdmin = Boolean(context?.is_platform_admin);
  const teaching = (context?.faculty_assignments || []).length > 0;
  const noClass =
    !(context?.classes || []).length && !teaching && !isPlatformAdmin;
  const scopedSubjects = versionedSyllabus?.subjects;
  const progressKnown = !progressLoading && !progressError && !progressStale;
  const progressSubjects = scopedSubjects
    ? scopedSubjects.map((subject) => {
        const ids = (subject.units || []).flatMap((unit) =>
          (unit.topics || []).map((topic) => String(topic.id)),
        );
        const done = progressKnown
          ? ids.filter((id) =>
              progress.some(
                (item) => item.done && String(item.topic_id) === id,
              ),
            ).length
          : null;
        return {
          id: subject.id,
          name: subject.name,
          code: subject.code,
          total: ids.length,
          done,
          percent:
            progressKnown && ids.length ? percent(done, ids.length) : null,
        };
      })
    : (dashboard?.subjects || []).length
      ? dashboard.subjects.map((subject) => ({
          id: subject.subject_id ?? subject.id,
          name: subject.name,
          code: subject.code,
          total: subject.topics_total ?? null,
          done: subject.topics_done ?? null,
          percent: subject.percent ?? null,
        }))
      : subjects.map((subject) => ({
          id: subject.id,
          name: subject.name,
          code: subject.code,
          total: null,
          done: null,
          percent: null,
        }));
  const topicTotal = progressSubjects.reduce(
    (sum, subject) => sum + (Number(subject.total) || 0),
    0,
  );
  const topicDone = progressSubjects.reduce(
    (sum, subject) => sum + (Number(subject.done) || 0),
    0,
  );
  const topicSummaryKnown = scopedSubjects
    ? progressKnown && topicTotal > 0
    : !dashboardLoading &&
      !dashboardError &&
      progressSubjects.some(
        (subject) =>
          subject.total != null && subject.total > 0 && subject.done != null,
      );
  const dashboardProgressSummary = summarizeSubjectProgress(progressSubjects, {
    available: scopedSubjects
      ? progressKnown
      : !dashboardLoading && !dashboardError && !dashboardStale,
  });
  const overall = scopedSubjects
    ? progressKnown && topicTotal
      ? percent(topicDone, topicTotal)
      : null
    : dashboardLoading || dashboardError
      ? null
      : (dashboard?.overall_percent ?? null);
  const due = deadlines
    .filter((d) => !d.done)
    .sort(
      (a, b) => (daysAway(a.due_date) ?? 9999) - (daysAway(b.due_date) ?? 9999),
    );
  const sessions = studyPlan
    .filter((item) => item.status === "planned")
    .sort((a, b) =>
      String(a.scheduled_for).localeCompare(String(b.scheduled_for)),
    );
  const syllabusTopicRows = (scopedSubjects || []).flatMap((subject) =>
    (subject.units || []).flatMap((unit) =>
      (unit.topics || []).map((topic) => ({
        ...topic,
        subject_id: subject.id,
        subject_name: subject.name,
        unit_title: topic.unit_title || unit.title,
      })),
    ),
  );
  const completedTopicIds = new Set(
    progressKnown
      ? progress
          .filter((item) => item.done)
          .map((item) => String(item.topic_id))
      : [],
  );
  const firstIncompleteTopic =
    syllabusTopicRows.find(
      (topic) => !completedTopicIds.has(String(topic.id)),
    ) || null;
  const allSyllabusTopicsComplete =
    progressKnown && syllabusTopicRows.length > 0 && !firstIncompleteTopic;
  const suggestedTopic = progressKnown
    ? firstIncompleteTopic
    : syllabusTopicRows[0] || null;
  const suggestedSubject =
    progressSubjects.find(
      (subject) => String(subject.id) === String(suggestedTopic?.subject_id),
    ) ||
    progressSubjects.find(
      (subject) => subject.total > 0 && subject.percent !== 100,
    ) ||
    progressSubjects.find((subject) => subject.total > 0) ||
    null;
  const { currentFrequency, retryFrequency } = useDashboardFrequency({
    accountId: user?.id,
    subjects,
    loadDashboardFrequency,
    enabled: !isPlatformAdmin && !teaching,
  });
  const practiceAnalytics = w.practiceSummary;
  const practiceActivity = practiceAnalytics?.daily_activity || [];
  const practiceActivityMax = Math.max(
    1,
    ...practiceActivity.map((item) => Number(item.count) || 0),
  );
  const verifiedGradedAttempts =
    Number(practiceAnalytics?.correct || 0) +
    Number(practiceAnalytics?.incorrect || 0);
  const verifiedAccuracy =
    verifiedGradedAttempts > 0
      ? Math.round(
          (Number(practiceAnalytics.correct || 0) / verifiedGradedAttempts) *
            100,
        )
      : null;
  const today = new Date().toLocaleDateString("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });

  if (isPlatformAdmin)
    return (
      <div className="fresh-workspace" data-workspace="platform-dashboard">
        <PageHeader
          page="home"
          eyebrow={`PLATFORM OPERATIONS / ${today.toUpperCase()}`}
          title={`Welcome, ${firstName(user)}.`}
          description="A working console for the people, academic structures and content that keep AcadBud trustworthy."
          actions={
            <Action onClick={() => setPage("admin", { section: "requests" })}>
              <Layers3 size={16} /> Open control room <ArrowUpRight size={15} />
            </Action>
          }
        />
        <section className="fresh-platform-hero">
          <div className="fresh-platform-hero-main">
            <Eyebrow>STEWARD THE PLATFORM</Eyebrow>
            <h2>
              Everything behind
              <br />
              <em>the learning experience.</em>
            </h2>
            <p>
              Work from the queue or domain that needs attention. Privileged
              operations remain scoped, deliberate and enforced by the backend.
            </p>
            <button
              className="fresh-platform-primary-link"
              onClick={() => setPage("admin", { section: "requests" })}
            >
              Review access queue <ArrowRight size={16} />
            </button>
          </div>
          <aside className="fresh-platform-principles">
            <span className="fresh-platform-principle-icon">
              <ShieldCheck size={20} />
            </span>
            <Eyebrow>OPERATING RULES</Eyebrow>
            <div>
              <b>Identity stays explicit</b>
              <small>
                Invitations, memberships and role grants are separate decisions.
              </small>
            </div>
            <div>
              <b>Curriculum stays versioned</b>
              <small>Drafting and publishing are separate actions.</small>
            </div>
            <div>
              <b>Questions stay attributable</b>
              <small>Verification and frequency claims need provenance.</small>
            </div>
          </aside>
        </section>
        <div className="fresh-platform-workstream-heading">
          <div>
            <Eyebrow>CONTROL PLANE</Eyebrow>
            <h2>Choose a workstream</h2>
            <p>Each area opens its dedicated operational workspace.</p>
          </div>
          <span>PLATFORM SUPERADMIN</span>
        </div>
        <section className="fresh-platform-workstreams">
          <article className="fresh-platform-workstream">
            <div className="fresh-platform-workstream-top">
              <span>01</span>
              <Users size={19} />
            </div>
            <Eyebrow>IDENTITY & ACCESS</Eyebrow>
            <h3>People and permissions</h3>
            <p>
              Review access requests, manage invitations, inspect user
              memberships and maintain question-author access.
            </p>
            <button onClick={() => setPage("admin", { section: "requests" })}>
              Open access queue <ArrowRight size={15} />
            </button>
            <button
              className="fresh-platform-secondary-link"
              onClick={() => setPage("admin", { section: "users" })}
            >
              Manage user access <ArrowUpRight size={14} />
            </button>
            <button
              className="fresh-platform-secondary-link"
              onClick={() => setPage("admin", { section: "audit" })}
            >
              Review audit activity <Activity size={14} />
            </button>
          </article>
          <article className="fresh-platform-workstream">
            <div className="fresh-platform-workstream-top">
              <span>02</span>
              <Landmark size={19} />
            </div>
            <Eyebrow>INSTITUTIONAL MODEL</Eyebrow>
            <h3>Institutions and cohorts</h3>
            <p>
              Maintain universities, colleges, academic programs and cohort
              structure for the catalogue.
            </p>
            <button
              onClick={() => setPage("admin", { section: "institutions" })}
            >
              Manage institutions <ArrowRight size={15} />
            </button>
            <button
              className="fresh-platform-secondary-link"
              onClick={() => setPage("admin", { section: "invitations" })}
            >
              Issue invitations <ArrowUpRight size={14} />
            </button>
          </article>
          <article className="fresh-platform-workstream">
            <div className="fresh-platform-workstream-top">
              <span>03</span>
              <BookOpen size={19} />
            </div>
            <Eyebrow>ACADEMIC CONTENT</Eyebrow>
            <h3>Curriculum publishing</h3>
            <p>
              Build canonical course trees, import curriculum rows, create
              drafts and publish immutable versions.
            </p>
            <button onClick={() => setPage("admin", { section: "curriculum" })}>
              Open curriculum <ArrowRight size={15} />
            </button>
            <button
              className="fresh-platform-secondary-link"
              onClick={() => setPage("subjects")}
            >
              Preview catalogue <ArrowUpRight size={14} />
            </button>
          </article>
          <article className="fresh-platform-workstream">
            <div className="fresh-platform-workstream-top">
              <span>04</span>
              <FileQuestion size={19} />
            </div>
            <Eyebrow>QUESTION QUALITY</Eyebrow>
            <h3>Question stewardship</h3>
            <p>
              Maintain structured questions, answer verification, paper identity
              and frequency provenance.
            </p>
            <button onClick={() => setPage("question-bank")}>
              Open question bank <ArrowRight size={15} />
            </button>
            <button
              className="fresh-platform-secondary-link"
              onClick={() => setPage("imports")}
            >
              Review paper intake <ArrowUpRight size={14} />
            </button>
          </article>
        </section>
      </div>
    );

  if (teaching)
    return (
      <div className="fresh-workspace" data-workspace="faculty-dashboard">
        <PageHeader
          page="home"
          eyebrow={`TEACHING DESK / ${today.toUpperCase()}`}
          title={`Good to see you, ${firstName(user)}.`}
          description="Your teaching work, content operations and class commitments in one working view."
          actions={
            <Action onClick={() => setPage("question-bank")}>
              <Plus size={16} /> Author a question
            </Action>
          }
        />
        <StaleDataNotices
          items={[
            {
              stale: catalogueStale,
              label: "subject catalogue",
              retry: retryCatalogue,
            },
            {
              stale: deadlinesStale,
              label: "commitments",
              retry: retryDeadlines,
            },
            {
              stale: studyPlanStale,
              label: "study sessions",
              retry: retryPlan,
            },
            {
              stale: announcementsStale,
              label: "class updates",
              retry: retryAnnouncements,
            },
          ]}
        />
        <div className="fresh-metric-grid four">
          <Metric
            label="Teaching assignments"
            value={context.faculty_assignments.length}
            note="Current subject scopes"
            icon={BookOpen}
          />
          <Metric
            label="Open deadlines"
            value={deadlinesLoading ? "…" : deadlinesError ? "—" : due.length}
            note={
              deadlinesError
                ? "Could not load deadlines"
                : "Class and personal commitments"
            }
            icon={CalendarClock}
            tone="clay"
          />
          <Metric
            label="Scheduled sessions"
            value={
              studyPlanLoading ? "…" : studyPlanError ? "—" : sessions.length
            }
            note={
              studyPlanError
                ? "Could not load sessions"
                : "Student plan data is not an attendance metric"
            }
            icon={CalendarDays}
            tone="tertiary"
          />
          <Metric
            label="Announcements"
            value={
              announcementsLoading
                ? "…"
                : announcementsError
                  ? "—"
                  : announcements.length
            }
            note={
              announcementsError
                ? "Could not load updates"
                : "Visible class updates"
            }
            icon={MessageSquareText}
            tone="quaternary"
          />
        </div>
        <div className="fresh-dashboard-split">
          <Surface className="fresh-faculty-work">
            <div className="fresh-section-title">
              <div>
                <Eyebrow>YOUR ASSIGNMENTS</Eyebrow>
                <h2>Teaching scope</h2>
              </div>
              <Tag tone="sage">
                {context.faculty_assignments.length} assigned
              </Tag>
            </div>
            {context.faculty_assignments.map((a) => (
              <div
                className="fresh-assignment-row"
                key={`${a.cohort_id}-${a.subject_id}`}
              >
                <span className="fresh-assignment-icon">
                  <BookOpen size={18} />
                </span>
                <div>
                  <b>
                    {a.subject_name || a.subject_code || "Assigned subject"}
                  </b>
                  <span>
                    {a.college_name || "College"} · {a.branch || "Cohort"} ·
                    intake {a.admission_year || "—"}
                  </span>
                </div>
                <Action
                  variant="quiet"
                  onClick={() =>
                    setPage("subjects", { subject_id: a.subject_id || null })
                  }
                >
                  Open <ArrowUpRight size={14} />
                </Action>
              </div>
            ))}
          </Surface>
          <ContentWorkflow w={w} />
        </div>
        {officialDeadlinesUnavailable && (
          <div className="fresh-message is-error" role="status">
            <span>
              {officialDeadlinesError ||
                "Official class deadlines could not be loaded; this list may be incomplete."}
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
        <Surface className="fresh-deadline-board">
          <div className="fresh-section-title">
            <div>
              <Eyebrow>COMING UP</Eyebrow>
              <h2>Deadlines requiring attention</h2>
            </div>
            <Action variant="quiet" onClick={() => setPage("deadlines")}>
              Open commitments <ArrowRight size={15} />
            </Action>
          </div>
          {deadlinesLoading ? (
            <WorkspaceLoading variant="list" label="Loading commitments" />
          ) : deadlinesError ? (
            <BlankSlate
              icon={CircleAlert}
              title="Commitments unavailable"
              body="The request failed, so this list cannot be treated as clear."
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
          ) : due.length ? (
            due
              .slice(0, 4)
              .map((item) => (
                <DeadlineLine
                  key={item.id}
                  item={item}
                  subjects={subjects}
                  onToggle={toggleDeadline}
                />
              ))
          ) : (
            <BlankSlate
              icon={CalendarClock}
              title="No open deadlines"
              body="The visible deadline list is clear."
            />
          )}
        </Surface>
      </div>
    );

  return (
    <StudentOverview
      data={{
        user,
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
        scopedSubjects,
        progressKnown,
        progressSubjects,
        dashboardProgressSummary,
        due,
        deadlinesLoading,
        deadlinesError,
        deadlinesStale,
        sessions,
        studyPlanLoading,
        studyPlanError,
        studyPlanStale,
        subjects,
        catalogueLoading,
        catalogueError,
        catalogueStale,
        suggestedTopic,
        suggestedSubject,
        allSyllabusTopicsComplete,
        practiceAnalytics,
        practiceActivity,
        practiceActivityMax,
        verifiedAccuracy,
        verifiedGradedAttempts,
        practiceSummaryLoading: w.practiceSummaryLoading,
        practiceSummaryError: w.practiceSummaryError,
        currentFrequency,
        announcements,
        announcementsLoading,
        announcementsError,
        announcementsStale,
        officialDeadlinesUnavailable,
        officialDeadlinesError,
        staleNotices: (
          <StaleDataNotices
            items={[
              {
                stale: dashboardStale,
                label: "dashboard summary",
                retry: retryDashboard,
              },
              {
                stale: catalogueStale,
                label: "subject catalogue",
                retry: retryCatalogue,
              },
              {
                stale: progressStale,
                label: "syllabus progress",
                retry: loadProgress,
              },
              {
                stale: deadlinesStale,
                label: "commitments",
                retry: retryDeadlines,
              },
              {
                stale: studyPlanStale,
                label: "study sessions",
                retry: retryPlan,
              },
              {
                stale: announcementsStale,
                label: "class updates",
                retry: retryAnnouncements,
              },
            ]}
          />
        ),
      }}
      actions={{
        setPage,
        retryDashboard,
        retryCatalogue,
        loadProgress,
        retryDeadlines,
        retryPlan,
        retryPracticeSummary: w.retryPracticeSummary,
        retryAnnouncements,
        retryFrequency,
        toggleDeadline,
      }}
    />
  );
}
export default function OverviewPage({ workspace: w }) {
  if (w.context?.is_college_admin && !w.context?.is_platform_admin)
    return <CollegeAdminPage workspace={w} />;
  return <StudentDashboard w={w} />;
}
