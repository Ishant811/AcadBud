import { useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  BookMarked,
  BookOpen,
  CalendarClock,
  CalendarDays,
  Check,
  ChevronRight,
  FileQuestion,
  Sparkles,
  Target,
} from "lucide-react";
import {
  EmptyState,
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
  announcements = [],
  announcementsLoading = false,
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
    <div className="nook-home nook-redesigned-home" data-workspace="student-dashboard">
      <header className="nook-page-intro">
        <div>
          <p className="nook-kicker">{today}</p>
          <h1>Good to see you, {firstNameFormatted}.</h1>
          <p className="nook-intro-copy">A clear view of what matters next. Start small, keep going.</p>
        </div>
        <button className="nook-context-pill" type="button" onClick={() => onNavigate("subjects")}>
          <BookOpen size={16} aria-hidden="true" />
          <span>{context?.classes?.[0]?.branch || "Your study space"}</span>
          <ArrowUpRight size={14} aria-hidden="true" />
        </button>
      </header>

      {!context?.classes?.length && !context?.faculty_assignments?.length && (
        <div className="nook-access-note">
          <span className="nook-note-symbol"><Sparkles size={17} aria-hidden="true" /></span>
          <div>
            <strong>{context?.student_selection?.access_request_status === "pending" ? "Class access is under review" : "Your learning space is ready"}</strong>
            <p>{context?.student_selection?.college_name ? `${context.student_selection.college_name} resources and personal study tools are available. Shared class content appears after access is approved.` : "Browse the academic catalogue and use your personal study tools. You can connect a college and class from account settings."}</p>
          </div>
        </div>
      )}

      <section className="nook-focus nook-focus-compact" aria-labelledby="nook-focus-title">
        <div className="nook-focus-main">
          <span className="nook-kicker nook-kicker-light"><Sparkles size={13} aria-hidden="true" /> YOUR NEXT CHAPTER</span>
          <h2 id="nook-focus-title">Progress is built<br className="nook-desktop-break" /> one topic at a time.</h2>
          <p>{progressTopicsTotal > 0 ? `${progressTopicsDone} of ${progressTopicsTotal} topics completed in your current syllabus.` : "Pick a subject, find your next topic, and make a little progress today."}</p>
          <div className="nook-focus-actions">
            <Button variant="accent" size="lg" onClick={() => onNavigate("subjects")}>Continue learning <ArrowRight size={16} aria-hidden="true" /></Button>
            <button type="button" className="nook-text-action" onClick={() => onNavigate("planner")}>See my plan <ArrowUpRight size={15} aria-hidden="true" /></button>
          </div>
        </div>
        <div className="nook-focus-progress">
          <div className="nook-progress-top"><span>OVERALL SYLLABUS</span><span><BookMarked size={15} aria-hidden="true" /></span></div>
          <div className="nook-progress-number">{overallProgress != null ? `${overallProgress}%` : "—"}</div>
          <div className="nook-progress-track" role="progressbar" aria-label="Overall syllabus progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={overallProgress == null ? 0 : Math.max(0, Math.min(100, Number(overallProgress) || 0))}><span style={{ width: `${Math.max(0, Math.min(100, Number(overallProgress) || 0))}%` }} /></div>
          <div className="nook-progress-bottom"><span>{progressTopicsDone} completed</span><span>{Math.max(0, progressTopicsTotal - progressTopicsDone)} to go</span></div>
          <div className="nook-focus-divider" />
          <div className="nook-next-deadline-label"><CalendarClock size={15} aria-hidden="true" /> NEXT DEADLINE</div>
          {featuredDeadline ? <><strong className="nook-next-deadline-title">{featuredDeadline.title}</strong><span className="nook-next-deadline-date">{deadlineState(featuredDeadline).label}</span></> : <><strong className="nook-next-deadline-title">Nothing urgent</strong><span className="nook-next-deadline-date">Your schedule is clear for now.</span></>}
        </div>
        <div className="nook-focus-decoration" aria-hidden="true"><span /><span /><span /></div>
      </section>

      <section className="nook-metrics" aria-label="Study overview">
        <article className="nook-metric"><span className="nook-metric-icon sage"><BookOpen size={18} /></span><div><span>Subjects</span><strong>{subjects.length}</strong><small>Available to explore</small></div></article>
        <article className="nook-metric"><span className="nook-metric-icon clay"><CalendarClock size={18} /></span><div><span>Open deadlines</span><strong>{pending.length}</strong><small>{pending.length ? "Keep these in view" : "Nothing pending"}</small></div></article>
        <article className="nook-metric"><span className="nook-metric-icon oat"><CalendarDays size={18} /></span><div><span>Planned sessions</span><strong>{nextItems.length}</strong><small>Ready when you are</small></div></article>
        <article className="nook-metric"><span className="nook-metric-icon green"><Target size={18} /></span><div><span>Syllabus complete</span><strong>{overallProgress != null ? `${overallProgress}%` : "—"}</strong><small>{scopedSubjects ? "Selected class syllabus" : "Available subjects"}</small></div></article>
      </section>

      <div className="nook-work-grid">
        <section className="nook-section nook-deadlines" aria-labelledby="nook-deadlines-title">
          <div className="nook-section-head"><div><span className="nook-kicker">STAY ON TRACK</span><h2 id="nook-deadlines-title">Coming up</h2><p>The things worth keeping in view.</p></div><button type="button" className="nook-inline-link" onClick={() => onNavigate("deadlines")}>All deadlines <ArrowRight size={14} /></button></div>
          {urgentDeadlines.length ? <div className="nook-deadline-list">{urgentDeadlines.map((item) => {
            const state = deadlineState(item);
            const subject = subjects.find((entry) => String(entry.id) === String(item.subject_id));
            const date = item.due_date ? new Date(`${String(item.due_date).slice(0, 10)}T12:00:00`) : null;
            return <article className="nook-deadline-row" key={item.id}><div className={`nook-date-block ${state.tone}`}><span>{date ? formatDate(item.due_date, { month: "short" }) : "—"}</span><strong>{date ? date.getDate() : "—"}</strong></div><div className="nook-row-copy"><strong>{item.title}</strong><span>{subject?.name || item.type || "Personal deadline"}</span><small className={`nook-status ${state.tone}`}>{state.label}</small></div><button type="button" className="nook-round-action" onClick={() => onToggleDeadline(item)} title="Mark complete" aria-label={`Mark ${item.title} complete`}><Check size={16} /></button></article>;
          })}</div> : <EmptyState title="You're clear for now" text="Add a personal deadline whenever something needs your attention." action="Add a deadline" onAction={() => onNavigate("deadlines")} />}
        </section>

        <section className="nook-section nook-planner" aria-labelledby="nook-planner-title">
          <div className="nook-section-head"><div><span className="nook-kicker">MAKE SPACE TO LEARN</span><h2 id="nook-planner-title">Study planner</h2><p>A little structure makes starting easier.</p></div><button type="button" className="nook-icon-link" onClick={() => onNavigate("planner")} aria-label="Open planner"><ArrowUpRight size={17} /></button></div>
          {nextItems.length ? <div className="nook-session-list">{nextItems.map((item, index) => <article className="nook-session-row" key={item.id}><span className={`nook-session-number n${index + 1}`}>0{index + 1}</span><div className="nook-row-copy"><strong>{item.title}</strong><span><CalendarDays size={13} /> {formatDate(item.scheduled_for)}</span></div><span className="nook-session-duration">{item.duration_minutes ? `${item.duration_minutes} min` : item.priority === 1 ? "High" : item.priority === 2 ? "Medium" : "Planned"}</span></article>)}</div> : <EmptyState title="Your planner is open" text="Create a study session or build a plan from your syllabus." action="Build my plan" onAction={() => onNavigate("planner")} />}
          <button type="button" className="nook-planner-footer" onClick={() => onNavigate("planner")}>Make time for your goals <ArrowRight size={15} /></button>
        </section>
      </div>

      <section className="nook-section nook-subject-section" aria-labelledby="nook-subject-title">
        <div className="nook-section-head"><div><span className="nook-kicker">YOUR LEARNING PATH</span><h2 id="nook-subject-title">Pick up where you left off</h2><p>Jump back into a subject without losing your place.</p></div><button type="button" className="nook-inline-link" onClick={() => onNavigate("subjects")}>All subjects <ArrowRight size={14} /></button></div>
        {subjects.length ? <div className="nook-subject-grid">{subjects.slice(0, 4).map((subject, index) => {
          const subjectProgress = progressSubjects.find((entry) => String(entry.subject_id) === String(subject.id)) || progressSubjects.find((entry) => entry.name === subject.name);
          const percent = Math.max(0, Math.min(100, Number(subjectProgress?.percent) || 0));
          return <button type="button" className={`nook-subject-card subject-${index % 4}`} key={subject.id} onClick={() => onNavigate("subjects", { subject_id: String(subject.id), topic_id: null })} aria-label={`${subject.name}: ${percent}% syllabus complete. Open syllabus.`}><span className="nook-subject-card-top"><span className="nook-subject-index">0{index + 1}</span><ArrowUpRight size={16} /></span><strong>{subject.name}</strong><span className="nook-subject-code">{subject.code || "SUBJECT"}</span><span className="nook-subject-progress"><span style={{ width: `${percent}%` }} /></span><span className="nook-subject-foot"><span>{percent}% complete</span><span>{subjectProgress?.topics_done ?? 0}/{subjectProgress?.topics_total ?? 0} topics</span></span></button>;
        })}</div> : <EmptyState title="Your subjects will appear here" text="Once your academic catalogue is available, open a subject and work through it topic by topic." action="Open subjects" onAction={() => onNavigate("subjects")} />}
      </section>

      <div className="nook-lower-grid">
        <section className="nook-section nook-pyq-section" aria-labelledby="nook-pyq-title"><div className="nook-section-head"><div><span className="nook-kicker">PRACTISE WITH PURPOSE</span><h2 id="nook-pyq-title">Topics worth revisiting</h2><p>Based on official previous-year papers available in AcadBud.</p></div><button type="button" className="nook-icon-link" onClick={() => onNavigate("papers")} aria-label="Explore previous-year questions"><ArrowUpRight size={17} /></button></div>
          {pyqLoading ? <div className="nook-loading" role="status"><span /> Checking official paper frequency…</div> : pyqInsights.length ? <div className="nook-topic-list">{pyqInsights.map((topic) => <button type="button" className="nook-topic-row" key={`${topic.subject_id}-${topic.topic_id}`} onClick={() => onNavigate("papers", { subject_id: String(topic.subject_id), topic_id: String(topic.topic_id) })}><span className="nook-topic-icon"><FileQuestion size={17} /></span><span className="nook-topic-copy"><strong>{topic.name}</strong><small>{topic.subject_name}</small></span><span className="nook-topic-frequency">{formatFrequency(topic)}</span><ChevronRight size={15} /></button>)}</div> : <div className="nook-soft-empty"><span className="nook-topic-icon"><FileQuestion size={18} /></span><div><strong>No verified frequency insights yet</strong><p>Topics will appear here when official paper data is available.</p><button type="button" className="nook-inline-link" onClick={() => onNavigate("papers")}>Browse PYQs <ArrowRight size={14} /></button></div></div>}
        </section>

        <section className="nook-section nook-announcements" aria-labelledby="nook-announcements-title"><div className="nook-section-head"><div><span className="nook-kicker">THE LATEST</span><h2 id="nook-announcements-title">From your class</h2><p>Updates shared with your learning space.</p></div><button type="button" className="nook-icon-link" onClick={() => onNavigate("announcements")} aria-label="View all announcements"><ArrowUpRight size={17} /></button></div>
          {announcementsLoading ? <p className="nook-announcement-empty" role="status">Loading class announcements…</p> : announcements.length ? <div className="nook-announcement-list">{announcements.slice(0, 3).map((item) => <article className="nook-announcement-row" key={item.id}><span className="nook-announcement-dot" /><div><strong>{item.title}</strong><p>{String(item.body || "").slice(0, 140)}{String(item.body || "").length > 140 ? "…" : ""}</p><small>{formatDate(item.created_at || item.published_at, { weekday: "short", day: "numeric", month: "short" })}</small></div></article>)}</div> : <p className="nook-announcement-empty">No class announcements right now. New updates will appear here when available.</p>}
        </section>
      </div>

      <footer className="nook-quick-links" aria-label="Quick actions"><span className="nook-kicker">NEED A QUICK START?</span><button type="button" onClick={() => onNavigate("subjects")}><BookMarked size={16} /> Browse syllabus <ArrowRight size={14} /></button><button type="button" onClick={() => onNavigate("papers")}><FileQuestion size={16} /> Practise PYQs <ArrowRight size={14} /></button><button type="button" onClick={() => onNavigate("deadlines")}><CalendarClock size={16} /> Manage deadlines <ArrowRight size={14} /></button></footer>
    </div>
  );
}
