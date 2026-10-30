import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  Activity, ArrowDownRight, ArrowLeft, ArrowRight, ArrowUpRight, Bookmark, BookOpen,
  CalendarClock, CalendarDays, Check, CheckCircle2, ChevronDown, ClipboardCheck,
  ChevronLeft, ChevronRight, CircleAlert, Clock3, Copy, FileQuestion,
  FileText, Landmark, Layers3, ListChecks, MessageSquareText, Plus, Palette as PaletteIcon,
  RefreshCw, Search, ShieldCheck, Sparkles, Target, Trash2, Upload, Users, X, Pencil,
} from "lucide-react";
import { API } from "@/lib/config.js";
import { useNavigate } from "react-router-dom";
import MathContent from "@/components/MathContent.jsx";
import { formatDateTime, localDateKey } from "@/lib/format.js";
import FreshCollegeAdmin from "./FreshCollegeAdmin.jsx";
import { filterAndSortQuestions, getQuestionYears } from "./questionOrdering.js";
import { FREQUENCY_YEAR_OPTIONS, getFrequencyAccessibleSummary, getFrequencyBarWidth, getFrequencyMetricText, hasEnoughVerifiedPapers } from "./frequencyPanel.js";
import StudyResponse from "./StudyResponse.jsx";
import { studyResultToText, studyQuizQuestionsForCopy } from "./studyResponse.js";
import { gradePracticeAttempt, isChoiceQuestion, isMultiChoiceQuestion, optionKeyForQuestion, summarizePracticeSet } from "./questionPractice.js";
import { clearPracticeAttempts, practiceAttemptStorageKey, readPracticeAttempts, writePracticeAttempts } from "./practiceAttemptSession.js";
import { summarizeSubjectProgress } from "./progressSummary.js";
import { createQuestionStudyContext, createTopicStudyContext, getStudyRequestLength, STUDY_REQUEST_MAX_LENGTH } from "@/lib/studyCompanionContext.js";

const PAGE_META = {
  home: ["Overview", "Your semester, made navigable.", "01 / OVERVIEW"],
  subjects: ["Syllabus studio", "Move through the curriculum with intent.", "02 / LEARN"],
  papers: ["Question lab", "Practice from the actual questions available to you.", "03 / PRACTICE"],
  deadlines: ["Commitments", "See what is due, decide what happens next.", "04 / ORGANIZE"],
  planner: ["Study calendar", "Put focused work on the days you can do it.", "05 / ORGANIZE"],
  announcements: ["Campus wire", "Class updates and private notifications, together but distinct.", "06 / COMMUNITY"],
  ai: ["Study companion", "Use your own material to work through a concept.", "07 / TOOLS"],
  imports: ["Paper intake", "Extract candidates, then review before anything is shared.", "08 / CONTENT OPS"],
  "quiz-lab": ["Quiz Lab", "Test what you know from the AcadBud question bank.", "09 / ASSESS"],
  bookmarks: ["Revision queue", "A spaced schedule for questions worth returning to.", "09 / LIBRARY"],
  settings: ["Preferences", "Account details and how AcadBud behaves for you.", "10 / ACCOUNT"],
  admin: ["Platform control room", "Access, institutions, curriculum and stewardship.", "11 / PLATFORM"],
  "question-bank": ["Question authoring", "Maintain structured questions and their provenance.", "12 / CONTENT OPS"],
};

const NOTIFICATION_PAGE_SIZE = 50;
const PALETTE_OPTIONS = [
  { value: "lavender-orbit", label: "Lavender Orbit", description: "Lavender, mint and deep indigo", background: "#25213F", primary: "#B9A7FF", secondary: "#8DE5C0" },
  { value: "peach-soda", label: "Peach Soda", description: "Warm coral and apricot", background: "#432731", primary: "#FF9BA4", secondary: "#FFBF91" },
  { value: "ocean-pop", label: "Ocean Pop", description: "Bright blue and aqua", background: "#123047", primary: "#7BCAFF", secondary: "#63D9CB" },
  { value: "mint-arcade", label: "Mint Arcade", description: "Fresh green with plum accents", background: "#18372C", primary: "#83E0A7", secondary: "#C1A5FF" },
  { value: "berry-blossom", label: "Berry Blossom", description: "Expressive berry and periwinkle", background: "#34203B", primary: "#E99ADD", secondary: "#ABB2FF" },
  { value: "graphite-neon", label: "Graphite Neon", description: "Charcoal and electric lime", background: "#24272B", primary: "#D6F36A", secondary: "#FF9AC1" },
];

function dateLabel(value, options = { weekday: "short", day: "numeric", month: "short" }) {
  if (!value) return "Date not set";
  const date = new Date(`${String(value).slice(0, 10)}T12:00:00`);
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleDateString("en-IN", options);
}
function daysAway(value) {
  if (!value) return null;
  const date = new Date(`${String(value).slice(0, 10)}T12:00:00`);
  if (Number.isNaN(date.getTime())) return null;
  const today = new Date(); today.setHours(12, 0, 0, 0);
  return Math.round((date.getTime() - today.getTime()) / 86400000);
}
function dueMeta(item) {
  const days = daysAway(item?.due_date);
  if (item?.done) return { label: "Completed", tone: "done" };
  if (days === null) return { label: "No date", tone: "neutral" };
  if (days < 0) return { label: `${Math.abs(days)}d overdue`, tone: "urgent" };
  if (days === 0) return { label: "Due today", tone: "urgent" };
  if (days === 1) return { label: "Tomorrow", tone: "soon" };
  if (days <= 7) return { label: `In ${days} days`, tone: "soon" };
  return { label: dateLabel(item.due_date), tone: "neutral" };
}
function topicsOf(syllabus) {
  return (syllabus?.units || []).flatMap((unit) => (unit.topics || []).map((topic) => ({ ...topic, unit_id: unit.id, unit_title: unit.title, unit_number: unit.number })));
}
function percent(done, total) { return total ? Math.round((done / total) * 100) : 0; }
function firstName(user) { const s = String(user?.email || "student").split("@")[0].replace(/[._-]+/g, " "); return s ? s.charAt(0).toUpperCase() + s.slice(1) : "student"; }

function PageHeader({ page, eyebrow, title, description, actions, compact = false }) {
  const meta = PAGE_META[page] || ["Workspace", "", "ACADBUD"];
  return <header className={`fresh-page-head${compact ? " is-compact" : ""}`}>
    <div className="fresh-heading-copy">
      <span className="fresh-overline">{eyebrow || meta[2]}</span>
      <h1>{title || meta[0]}</h1>
      <p>{description || meta[1]}</p>
    </div>
    {actions ? <div className="fresh-page-actions">{actions}</div> : null}
  </header>;
}
function Action({ children, onClick, type = "button", variant = "solid", disabled = false, title, ariaLabel, ariaExpanded, ariaControls, className = "" }) {
  return <button type={type} title={title} aria-label={ariaLabel} aria-expanded={ariaExpanded} aria-controls={ariaControls} className={`fresh-action fresh-action-${variant}${className ? ` ${className}` : ""}`} onClick={onClick} disabled={disabled}>{children}</button>;
}
function Surface({ children, className = "", as: Element = "section", ...props }) {
  return <Element className={`fresh-surface ${className}`} {...props}>{children}</Element>;
}
function Eyebrow({ children }) { return <span className="fresh-overline">{children}</span>; }
function Metric({ label, value, note, icon: Icon, tone = "sage" }) {
  return <div className={`fresh-metric tone-${tone}`}><div className="fresh-metric-top"><span>{label}</span>{Icon ? <Icon size={17} /> : null}</div><strong>{value}</strong>{note ? <small>{note}</small> : null}</div>;
}
function ProgressLine({ value = 0, label = "Progress" }) { const safe = Math.max(0, Math.min(100, Number(value) || 0)); return <div className="fresh-progress" role="progressbar" aria-label={label} aria-valuemin="0" aria-valuemax="100" aria-valuenow={safe} aria-valuetext={`${safe}% complete`}><span style={{ width: `${safe}%` }} /></div>; }
function BlankSlate({ icon: Icon = Layers3, title, body, action }) { return <div className="fresh-empty"><span className="fresh-empty-mark"><Icon size={19} /></span><div><h3>{title}</h3><p>{body}</p>{action || null}</div></div>; }
function StaleNotice({ label, onRetry }) {
  return <div className="fresh-message fresh-stale-notice" role="status">
    <span>The latest refresh for {label} failed. Showing the last successfully loaded data, which may be out of date.</span>
    {onRetry && <Action variant="outline" onClick={() => { void Promise.resolve().then(onRetry).catch(() => {}); }}><RefreshCw size={14} /> Retry</Action>}
  </div>;
}
function StaleDataNotices({ items = [] }) {
  const staleItems = items.filter((item) => item.stale);
  if (!staleItems.length) return null;
  return <div className="fresh-stale-stack" aria-label="Data freshness notices">
    {staleItems.map((item) => <StaleNotice key={item.label} label={item.label} onRetry={item.retry} />)}
  </div>;
}
function Field({ label, children, hint }) { return <label className="fresh-field"><span>{label}</span>{children}{hint ? <small>{hint}</small> : null}</label>; }
function Tag({ children, tone = "default" }) { return <span className={`fresh-tag tag-${tone}`}>{children}</span>; }

function FreshFrequencyPanel({ topics = [], frequency, loading = false, error = false, years = 5, onYearsChange, onRetry }) {
  const [metricIndex, setMetricIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const frequencyRows = frequency?.topics || [];
  const frequencyByTopic = new Map(frequencyRows.map((row) => [String(row.topic_id), row]));
  const rows = topics.map((topic, orderIndex) => ({ topic, frequency: frequencyByTopic.get(String(topic.id)), orderIndex }))
    .sort((a, b) => {
      const aAvailable = Boolean(a.frequency?.frequency_available && Number.isFinite(a.frequency.papers_with_topic));
      const bAvailable = Boolean(b.frequency?.frequency_available && Number.isFinite(b.frequency.papers_with_topic));
      if (aAvailable !== bAvailable) return aAvailable ? -1 : 1;
      if (aAvailable && bAvailable && a.frequency.papers_with_topic !== b.frequency.papers_with_topic) {
        return b.frequency.papers_with_topic - a.frequency.papers_with_topic;
      }
      return a.orderIndex - b.orderIndex;
    });
  const maxAppearances = rows.reduce((maximum, row) => {
    const count = row.frequency?.frequency_available ? Number(row.frequency.papers_with_topic) : 0;
    return Number.isFinite(count) ? Math.max(maximum, count) : maximum;
  }, 0);
  const enoughPapers = hasEnoughVerifiedPapers(frequency);

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return undefined;
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReducedMotion(query.matches);
    update();
    query.addEventListener?.("change", update);
    return () => query.removeEventListener?.("change", update);
  }, []);

  useEffect(() => {
    if (paused || reducedMotion || !enoughPapers) return undefined;
    const timer = window.setInterval(() => setMetricIndex((current) => current === 0 ? 1 : 0), 3000);
    return () => window.clearInterval(timer);
  }, [paused, reducedMotion, enoughPapers, years, frequency?.window_start, frequency?.window_end]);

  const baseLine = frequency && Number.isFinite(frequency.total_papers)
    ? `Based on ${frequency.total_papers} official papers with verified topic mappings${frequency.window_start != null && frequency.window_end != null ? `, ${frequency.window_start}–${frequency.window_end}` : ""}. Complete-paper coverage is not tracked.`
    : "A verified paper window is not available yet. Missing frequency data is not treated as zero.";

  const changeYears = (nextYears) => {
    if (nextYears === years) return;
    setMetricIndex(0);
    setPaused(false);
    onYearsChange?.(nextYears);
  };

  return <Surface className={`fresh-frequency-panel${reducedMotion ? " is-reduced-motion" : ""}`}>
    <div className="fresh-frequency-heading">
      <div>
        <Eyebrow>OFFICIAL PYQ SIGNALS</Eyebrow>
        <h2>Topic frequency</h2>
        <p>Explore verified appearances and question counts. These are not a measure of complete-paper coverage.</p>
      </div>
      <div className="fresh-frequency-years" role="group" aria-label="Frequency time window">
        {FREQUENCY_YEAR_OPTIONS.map((option) => <button type="button" key={option} onClick={() => changeYears(option)} className={years === option ? "active" : ""} aria-pressed={years === option}>{option} years</button>)}
      </div>
    </div>
    {loading && !frequency ? <div className="fresh-loading-panel fresh-loading-panel-compact" role="status" aria-live="polite"><div className="fresh-loading-lines" aria-hidden="true"><span /><span /><span /></div><p>Loading verified topic frequency for the last {years} years…</p></div>
      : error && !frequency ? <BlankSlate icon={CircleAlert} title="Topic frequency unavailable" body="AcadBud couldn't load verified PYQ frequency. The syllabus and saved progress remain available." action={<Action variant="outline" onClick={() => { void onRetry?.().catch?.(() => {}); }}><RefreshCw size={14} /> Retry frequency</Action>} />
        : !frequency || !enoughPapers ? <div className="fresh-frequency-insufficient" role="status"><span className="fresh-frequency-insufficient-mark"><Activity size={17} /></span><div><b>Not enough verified papers yet</b><p>{frequency?.total_papers == null ? "There isn't a verified paper window available for this subject yet." : `Only ${frequency.total_papers} official ${frequency.total_papers === 1 ? "paper has" : "papers have"} verified topic mappings in this window. At least 3 are needed to chart topic patterns.`}</p></div></div>
          : <>
            <div className="fresh-frequency-guidance"><span>Bars compare verified paper appearances across topics.</span>{paused && !reducedMotion ? <button type="button" onClick={() => setPaused(false)}>Resume 3-second rotation</button> : <span>Details rotate every 3 seconds</span>}</div>
            <div className="fresh-frequency-list" aria-label={`Verified topic frequency for the last ${years} years`}>
              {rows.map(({ topic, frequency: item }, index) => {
                const usable = Boolean(item?.frequency_available);
                const barWidth = getFrequencyBarWidth(item, maxAppearances);
                const nextMetric = metricIndex === 0 ? 1 : 0;
                return <article className="fresh-frequency-row" key={topic.id}>
                  <div className="fresh-frequency-row-main">
                    <span className="fresh-frequency-rank">{String(index + 1).padStart(2, "0")}</span>
                    <div className="fresh-frequency-topic-copy"><b>{topic.name}</b><small>{topic.unit_title || "Syllabus topic"}{topic.code ? ` · ${topic.code}` : ""}</small></div>
                    <div className="fresh-frequency-bar-wrap">
                      {barWidth == null ? <span className="fresh-frequency-unavailable">Unavailable</span> : <div className="fresh-frequency-bar" aria-hidden="true"><span style={{ width: `${barWidth}%` }} /></div>}
                    </div>
                    {usable ? reducedMotion ? <div className="fresh-frequency-metric-deck" aria-hidden="true">
                      <span className="fresh-frequency-metric is-current">{getFrequencyMetricText(item, 0, years)}</span>
                      <span className="fresh-frequency-metric is-current">{getFrequencyMetricText(item, 1, years)}</span>
                    </div> : <button type="button" className="fresh-frequency-metric-button" onClick={() => { setMetricIndex(nextMetric); setPaused(true); }} aria-label={`Show ${nextMetric === 0 ? "verified paper appearances" : "question count"} for all topics and pause rotation`} title="Switch the detail shown for every topic and pause rotation">
                      <span className="fresh-frequency-metric-deck" aria-hidden="true">
                        <span className={`fresh-frequency-metric${metricIndex === 0 ? " is-current" : ""}`}>{getFrequencyMetricText(item, 0, years)}</span>
                        <span className={`fresh-frequency-metric${metricIndex === 1 ? " is-current" : ""}`}>{getFrequencyMetricText(item, 1, years)}</span>
                      </span>
                    </button> : <span className="fresh-frequency-metric-unavailable">Verified frequency unavailable</span>}
                  </div>
                  <span className="fresh-sr-only">{getFrequencyAccessibleSummary(item, years)}</span>
                </article>;
              })}
              {!rows.length && <BlankSlate icon={BookOpen} title="No syllabus topics yet" body="Topic frequency will appear after this syllabus has topics and verified PYQ mappings." />}
            </div>
          </>}
    <p className="fresh-frequency-base">{baseLine}</p>
    <p className="fresh-frequency-footnote">Only explicitly verified official PYQs contribute. Paper counts show verified mappings; AcadBud does not yet model whether every question from each paper has been imported.</p>
  </Surface>;
}

function QuizDashboardCard({ workspaceApi, setPage }) {
  const navigate = useNavigate();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    let live = true;
    if (!workspaceApi?.quizzes?.history) {
      setLoading(false);
      setError(true);
      return undefined;
    }
    workspaceApi.quizzes.history({ limit: 3, offset: 0 })
      .then((response) => {
        if (!live) return;
        setItems(response?.items || []);
        setError(false);
      })
      .catch(() => { if (live) setError(true); })
      .finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [workspaceApi]);

  return <Surface className="fresh-quiz-dashboard-card" aria-labelledby="fresh-quiz-dashboard-title">
    <div className="fresh-section-title"><div><Eyebrow>05 / ASSESS</Eyebrow><h2 id="fresh-quiz-dashboard-title">Quiz Lab</h2><p>Exam-style practice, with saved results separate from Question Lab attempts.</p></div><Action onClick={() => setPage("quiz-lab")}><ClipboardCheck size={15} /> Start a quiz <ArrowRight size={14} /></Action></div>
    {loading ? <p className="fresh-status-copy" role="status">Loading your recent quiz results…</p>
      : error ? <p className="fresh-inline-error" role="alert">Quiz history could not be loaded. Open Quiz Lab to retry.</p>
        : items.length ? <div className="fresh-quiz-dashboard-list">{items.map((item) => <button type="button" key={item.id} className="fresh-quiz-dashboard-row" onClick={() => navigate(`/quiz-lab/${encodeURIComponent(item.id)}`)}><span className="fresh-quiz-dashboard-mark"><ClipboardCheck size={16} /></span><span className="fresh-quiz-dashboard-copy"><strong>{item.title}</strong><small>{item.total_questions} questions · {item.submitted_at ? dateLabel(String(item.submitted_at).slice(0, 10)) : "Recently completed"}</small></span><span className="fresh-quiz-dashboard-score">{item.score_percent == null ? "Review" : `${item.score_percent}%`}<small>{item.correct_count}/{item.gradable_count} gradable</small></span><ArrowUpRight size={14} /></button>)}</div>
          : <div className="fresh-quiz-dashboard-empty"><ClipboardCheck size={20} /><div><strong>Try your first assessment.</strong><p>Choose a topic quiz or build a timed test from your question bank.</p></div><Action variant="outline" onClick={() => setPage("quiz-lab")}>Explore Quiz Lab <ArrowRight size={14} /></Action></div>}
  </Surface>;
}

function FreshHome({ w }) {
  const { context, user, subjects, dashboard, dashboardLoading, dashboardError, dashboardStale, retryDashboard, progress = [], progressLoading, progressError, progressStale, loadProgress, catalogueLoading, catalogueError, catalogueStale, retryCatalogue, versionedSyllabus, deadlines = [], deadlinesLoading, deadlinesError, deadlinesStale, retryDeadlines, officialDeadlinesUnavailable, officialDeadlinesError, studyPlan = [], studyPlanLoading, studyPlanError, studyPlanStale, retryPlan, announcements = [], announcementsLoading, announcementsError, announcementsStale, retryAnnouncements, setPage, toggleDeadline, loadDashboardFrequency } = w;
  const isPlatformAdmin = Boolean(context?.is_platform_admin);
  const teaching = (context?.faculty_assignments || []).length > 0;
  const noClass = !(context?.classes || []).length && !teaching && !isPlatformAdmin;
  const scopedSubjects = versionedSyllabus?.subjects;
  const progressKnown = !progressLoading && !progressError && !progressStale;
  const progressSubjects = scopedSubjects ? scopedSubjects.map((subject) => {
    const ids = (subject.units || []).flatMap((unit) => (unit.topics || []).map((topic) => String(topic.id)));
    const done = progressKnown ? ids.filter((id) => progress.some((item) => item.done && String(item.topic_id) === id)).length : null;
    return { id: subject.id, name: subject.name, code: subject.code, total: ids.length, done, percent: progressKnown && ids.length ? percent(done, ids.length) : null };
  }) : (dashboard?.subjects || []).length ? dashboard.subjects.map((subject) => ({ id: subject.subject_id ?? subject.id, name: subject.name, code: subject.code, total: subject.topics_total ?? null, done: subject.topics_done ?? null, percent: subject.percent ?? null })) : subjects.map((subject) => ({ id: subject.id, name: subject.name, code: subject.code, total: null, done: null, percent: null }));
  const topicTotal = progressSubjects.reduce((sum, subject) => sum + (Number(subject.total) || 0), 0);
  const topicDone = progressSubjects.reduce((sum, subject) => sum + (Number(subject.done) || 0), 0);
  const topicSummaryKnown = scopedSubjects ? progressKnown && topicTotal > 0 : (!dashboardLoading && !dashboardError && progressSubjects.some((subject) => subject.total != null && subject.total > 0 && subject.done != null));
  const dashboardProgressSummary = summarizeSubjectProgress(progressSubjects, { available: scopedSubjects ? progressKnown : (!dashboardLoading && !dashboardError && !dashboardStale) });
  const overall = scopedSubjects ? (progressKnown && topicTotal ? percent(topicDone, topicTotal) : null) : (dashboardLoading || dashboardError ? null : (dashboard?.overall_percent ?? null));
  const due = deadlines.filter((d) => !d.done).sort((a, b) => (daysAway(a.due_date) ?? 9999) - (daysAway(b.due_date) ?? 9999));
  const sessions = studyPlan.filter((item) => item.status === "planned").sort((a, b) => String(a.scheduled_for).localeCompare(String(b.scheduled_for)));
  const syllabusTopicRows = (scopedSubjects || []).flatMap((subject) => (subject.units || []).flatMap((unit) => (unit.topics || []).map((topic) => ({
    ...topic,
    subject_id: subject.id,
    subject_name: subject.name,
    unit_title: topic.unit_title || unit.title,
  }))));
  const completedTopicIds = new Set(progressKnown ? progress.filter((item) => item.done).map((item) => String(item.topic_id)) : []);
  const firstIncompleteTopic = syllabusTopicRows.find((topic) => !completedTopicIds.has(String(topic.id))) || null;
  const allSyllabusTopicsComplete = progressKnown && syllabusTopicRows.length > 0 && !firstIncompleteTopic;
  const suggestedTopic = progressKnown ? firstIncompleteTopic : (syllabusTopicRows[0] || null);
  const suggestedSubject = progressSubjects.find((subject) => String(subject.id) === String(suggestedTopic?.subject_id))
    || progressSubjects.find((subject) => subject.total > 0 && subject.percent !== 100)
    || progressSubjects.find((subject) => subject.total > 0)
    || null;
  const [frequencyRetryToken, setFrequencyRetryToken] = useState(0);
  const [frequencyState, setFrequencyState] = useState({ key: "", topics: [], loading: false, failed: 0, requested: 0 });
  const subjectKey = subjects.map((s) => s.id).join(",");
  useEffect(() => {
    if (!subjects.length || !loadDashboardFrequency || isPlatformAdmin || teaching) {
      setFrequencyState({ key: subjectKey, topics: [], loading: false, failed: 0, requested: 0 });
      return undefined;
    }
    let live = true;
    const frequencySubjects = subjects.slice(0, 8);
    setFrequencyState({ key: subjectKey, topics: [], loading: true, failed: 0, requested: frequencySubjects.length });
    Promise.allSettled(frequencySubjects.map(async (subject) => ({ subject, result: await loadDashboardFrequency(subject.id) })))
      .then((results) => {
        if (!live) return;
        const list = [];
        let failed = 0;
        for (const outcome of results) {
          if (outcome.status === "rejected") { failed += 1; continue; }
          const { subject, result } = outcome.value;
          const rawTotal = result?.total_papers;
          if (rawTotal == null || rawTotal === "" || !Number.isFinite(Number(rawTotal)) || Number(rawTotal) < 0) {
            failed += 1;
            continue;
          }
          const total = Number(rawTotal);
          if (total === 0) continue;
          for (const topic of result?.topics || []) {
            if (topic.frequency_available && topic.papers_with_topic != null && Number(topic.papers_with_topic) > 0)
              list.push({ ...topic, subject_id: subject.id, subject_name: subject.name, total });
          }
        }
        list.sort((a, b) => (Number(b.papers_with_topic) / b.total) - (Number(a.papers_with_topic) / a.total));
        setFrequencyState({ key: subjectKey, topics: list.slice(0, 3), loading: false, failed, requested: results.length });
      });
    return () => { live = false; };
  }, [subjectKey, subjects, loadDashboardFrequency, isPlatformAdmin, teaching, frequencyRetryToken]);
  const currentFrequency = frequencyState.key === subjectKey ? frequencyState : { key: subjectKey, topics: [], loading: Boolean(subjects.length && loadDashboardFrequency && !isPlatformAdmin && !teaching), failed: 0, requested: Math.min(subjects.length, 8) };
  const practiceAnalytics = w.practiceSummary;
  const practiceActivity = practiceAnalytics?.daily_activity || [];
  const practiceActivityMax = Math.max(1, ...practiceActivity.map((item) => Number(item.count) || 0));
  const verifiedGradedAttempts = Number(practiceAnalytics?.correct || 0) + Number(practiceAnalytics?.incorrect || 0);
  const verifiedAccuracy = verifiedGradedAttempts > 0 ? Math.round((Number(practiceAnalytics.correct || 0) / verifiedGradedAttempts) * 100) : null;
  const today = new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" });

  if (isPlatformAdmin) return <div className="fresh-workspace" data-workspace="platform-dashboard">
    <PageHeader page="home" eyebrow={`PLATFORM OPERATIONS / ${today.toUpperCase()}`} title={`Welcome, ${firstName(user)}.`} description="A working console for the people, academic structures and content that keep AcadBud trustworthy." actions={<Action onClick={() => setPage("admin", { section: "requests" })}><Layers3 size={16} /> Open control room <ArrowUpRight size={15} /></Action>} />
    <section className="fresh-platform-hero"><div className="fresh-platform-hero-main"><Eyebrow>STEWARD THE PLATFORM</Eyebrow><h2>Everything behind<br /><em>the learning experience.</em></h2><p>Work from the queue or domain that needs attention. Privileged operations remain scoped, deliberate and enforced by the backend.</p><button className="fresh-platform-primary-link" onClick={() => setPage("admin", { section: "requests" })}>Review access queue <ArrowRight size={16} /></button></div><aside className="fresh-platform-principles"><span className="fresh-platform-principle-icon"><ShieldCheck size={20} /></span><Eyebrow>OPERATING RULES</Eyebrow><div><b>Identity stays explicit</b><small>Invitations, memberships and role grants are separate decisions.</small></div><div><b>Curriculum stays versioned</b><small>Drafting and publishing are separate actions.</small></div><div><b>Questions stay attributable</b><small>Verification and frequency claims need provenance.</small></div></aside></section>
    <div className="fresh-platform-workstream-heading"><div><Eyebrow>CONTROL PLANE</Eyebrow><h2>Choose a workstream</h2><p>Each area opens its dedicated operational workspace.</p></div><span>PLATFORM SUPERADMIN</span></div>
    <section className="fresh-platform-workstreams">
      <article className="fresh-platform-workstream"><div className="fresh-platform-workstream-top"><span>01</span><Users size={19} /></div><Eyebrow>IDENTITY & ACCESS</Eyebrow><h3>People and permissions</h3><p>Review access requests, manage invitations, inspect user memberships and maintain question-author access.</p><button onClick={() => setPage("admin", { section: "requests" })}>Open access queue <ArrowRight size={15} /></button><button className="fresh-platform-secondary-link" onClick={() => setPage("admin", { section: "users" })}>Manage user access <ArrowUpRight size={14} /></button><button className="fresh-platform-secondary-link" onClick={() => setPage("admin", { section: "audit" })}>Review audit activity <Activity size={14} /></button></article>
      <article className="fresh-platform-workstream"><div className="fresh-platform-workstream-top"><span>02</span><Landmark size={19} /></div><Eyebrow>INSTITUTIONAL MODEL</Eyebrow><h3>Institutions and cohorts</h3><p>Maintain universities, colleges, academic programs and cohort structure for the catalogue.</p><button onClick={() => setPage("admin", { section: "institutions" })}>Manage institutions <ArrowRight size={15} /></button><button className="fresh-platform-secondary-link" onClick={() => setPage("admin", { section: "invitations" })}>Issue invitations <ArrowUpRight size={14} /></button></article>
      <article className="fresh-platform-workstream"><div className="fresh-platform-workstream-top"><span>03</span><BookOpen size={19} /></div><Eyebrow>ACADEMIC CONTENT</Eyebrow><h3>Curriculum publishing</h3><p>Build canonical course trees, import curriculum rows, create drafts and publish immutable versions.</p><button onClick={() => setPage("admin", { section: "curriculum" })}>Open curriculum <ArrowRight size={15} /></button><button className="fresh-platform-secondary-link" onClick={() => setPage("subjects")}>Preview catalogue <ArrowUpRight size={14} /></button></article>
      <article className="fresh-platform-workstream"><div className="fresh-platform-workstream-top"><span>04</span><FileQuestion size={19} /></div><Eyebrow>QUESTION QUALITY</Eyebrow><h3>Question stewardship</h3><p>Maintain structured questions, answer verification, paper identity and frequency provenance.</p><button onClick={() => setPage("question-bank")}>Open question bank <ArrowRight size={15} /></button><button className="fresh-platform-secondary-link" onClick={() => setPage("imports")}>Review paper intake <ArrowUpRight size={14} /></button></article>
    </section>
  </div>;

  if (teaching) return <div className="fresh-workspace" data-workspace="faculty-dashboard">
    <PageHeader page="home" eyebrow={`TEACHING DESK / ${today.toUpperCase()}`} title={`Good to see you, ${firstName(user)}.`} description="Your teaching work, content operations and class commitments in one working view." actions={<Action onClick={() => setPage("question-bank")}><Plus size={16} /> Author a question</Action>} />
    <StaleDataNotices items={[
      { stale: catalogueStale, label: "subject catalogue", retry: retryCatalogue },
      { stale: deadlinesStale, label: "commitments", retry: retryDeadlines },
      { stale: studyPlanStale, label: "study sessions", retry: retryPlan },
      { stale: announcementsStale, label: "class updates", retry: retryAnnouncements },
    ]} />
    <div className="fresh-metric-grid four"><Metric label="Teaching assignments" value={context.faculty_assignments.length} note="Current subject scopes" icon={BookOpen} /><Metric label="Open deadlines" value={deadlinesLoading ? "…" : deadlinesError ? "—" : due.length} note={deadlinesError ? "Could not load deadlines" : "Class and personal commitments"} icon={CalendarClock} tone="clay" /><Metric label="Scheduled sessions" value={studyPlanLoading ? "…" : studyPlanError ? "—" : sessions.length} note={studyPlanError ? "Could not load sessions" : "Student plan data is not an attendance metric"} icon={CalendarDays} tone="tertiary" /><Metric label="Announcements" value={announcementsLoading ? "…" : announcementsError ? "—" : announcements.length} note={announcementsError ? "Could not load updates" : "Visible class updates"} icon={MessageSquareText} tone="quaternary" /></div>
    <div className="fresh-dashboard-split"><Surface className="fresh-faculty-work"><div className="fresh-section-title"><div><Eyebrow>YOUR ASSIGNMENTS</Eyebrow><h2>Teaching scope</h2></div><Tag tone="sage">{context.faculty_assignments.length} assigned</Tag></div>{context.faculty_assignments.map((a) => <div className="fresh-assignment-row" key={`${a.cohort_id}-${a.subject_id}`}><span className="fresh-assignment-icon"><BookOpen size={18} /></span><div><b>{a.subject_name || a.subject_code || "Assigned subject"}</b><span>{a.college_name || "College"} · {a.branch || "Cohort"} · intake {a.admission_year || "—"}</span></div><Action variant="quiet" onClick={() => setPage("subjects", { subject_id: a.subject_id || null })}>Open <ArrowUpRight size={14} /></Action></div>)}</Surface><Surface className="fresh-action-stack"><Eyebrow>CONTENT WORKFLOW</Eyebrow><h2>Build trusted course material.</h2><button onClick={() => setPage("question-bank")}><span><FileQuestion size={18} /></span><div><b>Question authoring</b><small>Create, verify and maintain questions</small></div><ArrowRight size={17} /></button><button onClick={() => setPage("imports")}><span><Upload size={18} /></span><div><b>Review PDF imports</b><small>Drafts need a human decision</small></div><ArrowRight size={17} /></button><button onClick={() => setPage("deadlines")}><span><CalendarClock size={18} /></span><div><b>Class deadlines</b><small>Create or review shared commitments</small></div><ArrowRight size={17} /></button><button onClick={() => setPage("announcements")}><span><MessageSquareText size={18} /></span><div><b>Class announcements</b><small>Publish scoped updates</small></div><ArrowRight size={17} /></button></Surface></div>
    {officialDeadlinesUnavailable && <div className="fresh-message is-error" role="status"><span>{officialDeadlinesError || "Official class deadlines could not be loaded; this list may be incomplete."}</span><Action variant="outline" onClick={() => { void retryDeadlines().catch(() => {}); }}><RefreshCw size={14} /> Retry deadlines</Action></div>}
    <Surface className="fresh-deadline-board"><div className="fresh-section-title"><div><Eyebrow>COMING UP</Eyebrow><h2>Deadlines requiring attention</h2></div><Action variant="quiet" onClick={() => setPage("deadlines")}>Open commitments <ArrowRight size={15} /></Action></div>{deadlinesLoading ? <div className="fresh-loading-panel" role="status" aria-live="polite"><div className="fresh-loading-lines" aria-hidden="true"><span /><span /><span /></div><p>Loading commitments…</p></div> : deadlinesError ? <BlankSlate icon={CircleAlert} title="Commitments unavailable" body="The request failed, so this list cannot be treated as clear." action={<Action variant="outline" onClick={() => { void retryDeadlines().catch(() => {}); }}>Retry commitments <RefreshCw size={14} /></Action>} /> : due.length ? due.slice(0, 4).map((item) => <DeadlineLine key={item.id} item={item} subjects={subjects} onToggle={toggleDeadline} />) : <BlankSlate icon={CalendarClock} title="No open deadlines" body="The visible deadline list is clear." />}</Surface>
  </div>;

  const firstScoped = context?.classes?.[0];
  return <div className="fresh-workspace" data-workspace="student-dashboard">
    <PageHeader page="home" eyebrow={`YOUR STUDY DESK / ${today.toUpperCase()}`} title={`Good to see you, ${firstName(user)}.`} description="A clear view of what matters next. Start small, keep going." actions={<button className="fresh-context-button" onClick={() => setPage("subjects")}><span className="fresh-context-mark"><BookOpen size={17} /></span><span><small>YOUR STUDY SPACE</small><b>{firstScoped?.branch || context?.student_selection?.branch || "Browse the catalogue"}</b></span><ArrowUpRight size={15} /></button>} />
    <StaleDataNotices items={[
      { stale: dashboardStale, label: "dashboard summary", retry: retryDashboard },
      { stale: catalogueStale, label: "subject catalogue", retry: retryCatalogue },
      { stale: progressStale, label: "syllabus progress", retry: w.loadProgress },
      { stale: deadlinesStale, label: "commitments", retry: retryDeadlines },
      { stale: studyPlanStale, label: "study sessions", retry: retryPlan },
      { stale: announcementsStale, label: "class updates", retry: retryAnnouncements },
    ]} />
    {noClass && <div className="fresh-access-note"><span><CircleAlert size={17} /></span><div><b>Your class access is not linked yet.</b><p>You can explore the public catalogue. Class-only resources will appear when access is approved.</p></div><Action variant="outline" onClick={() => setPage("settings")}>Study context <ArrowRight size={15} /></Action></div>}
    <section className="fresh-snapshot-group" aria-label="Semester snapshot and key indicators">
    <section className="fresh-progress-hero"><div className="fresh-hero-copy"><Eyebrow>SEMESTER SNAPSHOT</Eyebrow><h2>Make steady progress.<br /><em>One topic at a time.</em></h2><p>Completion reflects the topics currently available in your selected syllabus. It does not measure study time.</p><div className="fresh-hero-detail"><div><strong>{overall == null ? "—" : `${overall}%`}</strong><span>syllabus covered</span></div><div className="fresh-hero-divider" /><div><strong>{topicSummaryKnown ? `${topicDone}/${topicTotal || "—"}` : "—"}</strong><span>topics completed</span></div></div></div><div className="fresh-hero-track-area"><div className="fresh-ring" style={{ "--fresh-progress": `${overall == null ? 0 : overall}%` }}><div><strong>{overall == null ? "—" : overall}</strong><small>{overall == null ? "No data" : "% complete"}</small></div></div><div className="fresh-hero-ring-caption"><span className="fresh-status-dot" /> {overall == null ? (progressLoading || dashboardLoading ? "Loading progress…" : scopedSubjects && progressKnown && topicTotal === 0 ? "No topics to measure yet" : "Progress unavailable") : overall === 100 ? "Syllabus covered" : "Keep your rhythm"}</div>{progressError && scopedSubjects && <p className="fresh-progress-unavailable" role="alert">Saved progress could not be loaded. Progress is shown as unavailable, not 0%. <button type="button" onClick={() => { void Promise.resolve(w.loadProgress?.()).catch(() => {}); }}>Retry progress</button></p>}{dashboardError && !scopedSubjects && <p className="fresh-progress-unavailable" role="alert">The dashboard summary could not be loaded. <button type="button" onClick={() => { void retryDashboard().catch(() => {}); }}>Retry summary</button></p>}</div><div className="fresh-hero-corner" aria-hidden="true">AB / 01</div></section>
    {officialDeadlinesUnavailable && <div className="fresh-message is-error" role="status"><span>{officialDeadlinesError || "Official class deadlines could not be loaded. The deadline summary may be incomplete."}</span><Action variant="outline" onClick={() => { void retryDeadlines().catch(() => {}); }}><RefreshCw size={14} /> Retry deadlines</Action></div>}
     <div className="fresh-metric-grid four"><Metric label="Available subjects" value={catalogueLoading && !subjects.length ? "…" : catalogueError && !subjects.length ? "—" : subjects.length} note={catalogueError && !subjects.length ? "Catalogue unavailable" : "In your current catalogue"} icon={BookOpen} /><Metric label="Open deadlines" value={deadlinesLoading ? "…" : deadlinesError ? "—" : due.length} note={deadlinesError ? "Could not load deadlines" : due[0] ? dueMeta(due[0]).label : "Nothing pending"} icon={CalendarClock} tone="clay" /><Metric label="Planned sessions" value={studyPlanLoading ? "…" : studyPlanError ? "—" : sessions.length} note={studyPlanError ? "Could not load sessions" : "Your personal study plan"} icon={CalendarDays} tone="tertiary" /><Metric label="Class updates" value={announcementsLoading ? "…" : announcementsError ? "—" : announcements.length} note={announcementsError ? "Could not load updates" : "Published announcements"} icon={MessageSquareText} tone="quaternary" /></div>
    </section>
    <Surface className="fresh-progress-summary" aria-labelledby="fresh-progress-summary-title">
      <div className="fresh-section-title"><div><Eyebrow>YOUR PROGRESS</Eyebrow><h2 id="fresh-progress-summary-title">Progress at a glance</h2><p>Based on confirmed topic completion in the available syllabus, not study time.</p></div>{dashboardProgressSummary.status === "known" && <Tag tone="sage">{dashboardProgressSummary.percent}% covered</Tag>}</div>
      {dashboardProgressSummary.status === "known" ? <div className="fresh-progress-summary-grid">
        <div className="fresh-progress-summary-primary"><span>Topics completed</span><strong>{dashboardProgressSummary.completedTopics}<small> / {dashboardProgressSummary.totalTopics}</small></strong><ProgressLine value={dashboardProgressSummary.percent} label="Overall topic completion" /></div>
        <div><span>Still to complete</span><strong>{dashboardProgressSummary.remainingTopics}</strong><small>Topics not yet marked complete</small></div>
        <div><span>Subjects underway</span><strong>{dashboardProgressSummary.inProgressSubjects}</strong><small>{dashboardProgressSummary.completeSubjects} fully covered · {dashboardProgressSummary.notStartedSubjects} not started</small></div>
      </div> : dashboardProgressSummary.status === "empty" ? <BlankSlate icon={BookOpen} title="No topics to measure yet" body="Progress will appear when your selected catalogue contains syllabus topics." action={<Action variant="outline" onClick={() => setPage("subjects")}>Open syllabus <ArrowRight size={14} /></Action>} /> : <BlankSlate icon={CircleAlert} title="Progress breakdown unavailable" body="AcadBud could not verify all topic totals and completion values, so no aggregate has been inferred." action={<Action variant="outline" onClick={() => { void Promise.resolve(scopedSubjects ? loadProgress?.() : retryDashboard()).catch(() => {}); }}>Retry progress <RefreshCw size={14} /></Action>} />}
    </Surface>
    <Surface className="fresh-learning-analytics" aria-labelledby="fresh-learning-analytics-title">
      <div className="fresh-section-title"><div><Eyebrow>LEARNING ACTIVITY</Eyebrow><h2 id="fresh-learning-analytics-title">Practice over time</h2><p>Based on attempts saved to your account. Only server-verified choice results contribute to accuracy.</p></div><Action variant="outline" onClick={() => setPage("papers")}><FileQuestion size={15} /> Practise questions <ArrowRight size={14} /></Action></div>
      {w.practiceSummaryLoading && !practiceAnalytics ? <div className="fresh-loading-panel fresh-loading-panel-compact" role="status" aria-live="polite"><div className="fresh-loading-lines" aria-hidden="true"><span /><span /><span /></div><p>Loading practice activity…</p></div>
        : w.practiceSummaryError && !practiceAnalytics ? <BlankSlate icon={CircleAlert} title="Practice activity unavailable" body="The activity summary could not be loaded. AcadBud has not treated that failure as zero attempts." action={<Action variant="outline" onClick={() => { void Promise.resolve(w.retryPracticeSummary?.()).catch(() => {}); }}>Retry activity <RefreshCw size={14} /></Action>} />
          : practiceAnalytics?.status === "available" ? <>
            {w.practiceSummaryStale && <p className="fresh-muted-note" role="status">Showing the last successfully loaded activity summary. It may be out of date.</p>}
            <div className="fresh-learning-metrics"><div><span>Saved attempts</span><strong>{practiceAnalytics.total_attempts}</strong><small>Across all recorded history</small></div><div><span>Last 30 days</span><strong>{practiceAnalytics.attempts_last_30_days}</strong><small>Attempts submitted</small></div><div><span>Questions seen</span><strong>{practiceAnalytics.unique_questions}</strong><small>Distinct question records</small></div><div><span>Verified accuracy</span><strong>{verifiedAccuracy == null ? "—" : `${verifiedAccuracy}%`}</strong><small>{verifiedGradedAttempts ? `${verifiedGradedAttempts} verified graded attempts` : "No verified graded attempts yet"}</small></div></div>
            <div className="fresh-learning-activity-area"><div className="fresh-learning-activity-head"><div><b>Last {practiceActivity.length || 14} days</b><span>Daily submitted attempts</span></div><Tag tone="sage">{practiceAnalytics.active_days} active days all-time</Tag></div><div className="fresh-learning-activity-bars" role="img" aria-label={`Daily practice attempts for the last ${practiceActivity.length || 14} days: ${practiceActivity.map((item) => `${item.day}, ${item.count} attempts`).join("; ")}`}>
              {practiceActivity.map((item) => <span key={item.day} title={`${item.day}: ${item.count} attempt${Number(item.count) === 1 ? "" : "s"}`} className={Number(item.count) ? "has-activity" : ""} style={{ height: `${Math.max(6, (Number(item.count) / practiceActivityMax) * 100)}%` }} />)}
            </div><div className="fresh-learning-activity-axis"><span>{practiceActivity[0]?.day || ""}</span><span>{practiceActivity[Math.floor(practiceActivity.length / 2)]?.day || ""}</span><span>{practiceActivity.at(-1)?.day || ""}</span></div></div>
            {practiceAnalytics.subjects?.length > 0 && <div className="fresh-learning-subject-breakdown"><div className="fresh-learning-subject-heading"><b>By subject</b><span>Accuracy excludes written and unverified attempts.</span></div>{practiceAnalytics.subjects.slice(0, 5).map((item) => <div className="fresh-learning-subject-row" key={item.subject_id}><span><b>{item.subject_name}</b><small>{item.attempts} attempts · {item.correct + item.incorrect} verified graded</small></span><strong>{item.accuracy_percent == null ? "—" : `${item.accuracy_percent}%`}</strong></div>)}</div>}
          </>
          : <BlankSlate icon={Activity} title="Your practice history starts here" body="Submit an answer in Question Lab to begin tracking activity. Written responses are kept for review and are never automatically graded." action={<Action onClick={() => setPage("papers")}><FileQuestion size={15} /> Open Question Lab</Action>} />}
    </Surface>
    <Surface className="fresh-next-step-board">
      <div className="fresh-section-title"><div><Eyebrow>YOUR NEXT MOVES</Eyebrow><h2>Pick a useful next step</h2><p>Suggestions come from your available syllabus, commitments and plan—not invented study scores.</p></div><Tag tone="sage">Study desk</Tag></div>
      <div className="fresh-next-step-grid">
        <article className="fresh-next-step-card next-step-learning"><div className="fresh-next-step-top"><span className="fresh-next-step-icon"><BookOpen size={18} /></span><Eyebrow>01 / LEARN</Eyebrow></div><h3>{suggestedTopic?.name || (allSyllabusTopicsComplete ? "All listed topics covered" : suggestedSubject?.name || "Explore your syllabus")}</h3><p>{suggestedTopic ? `${suggestedTopic.subject_name} · ${suggestedTopic.unit_title || "Next topic in the syllabus"}${progressKnown ? " · not yet marked complete" : " · progress needs confirmation"}` : allSyllabusTopicsComplete ? "Every topic in the available syllabus is marked complete. You can revisit any subject whenever you need to review." : suggestedSubject ? `${suggestedSubject.name} is available to explore. Topic-level suggestions are unavailable without the published topic tree.` : "Choose a subject to see its topic map and personal progress."}</p><button onClick={() => setPage("subjects", { subject_id: suggestedTopic?.subject_id ?? suggestedSubject?.id ?? null, topic_id: suggestedTopic?.id ?? null })}>{suggestedTopic ? "Open suggested topic" : "Browse syllabus"}<ArrowRight size={15} /></button></article>
        <article className="fresh-next-step-card next-step-practice"><div className="fresh-next-step-top"><span className="fresh-next-step-icon"><FileQuestion size={18} /></span><Eyebrow>02 / PRACTICE</Eyebrow></div><h3>{suggestedTopic ? `Practise ${suggestedTopic.name}` : allSyllabusTopicsComplete ? "Revisit a question" : "Practise a topic"}</h3><p>{suggestedTopic ? `Go straight to available questions for ${suggestedTopic.subject_name}. Official answer keys remain hidden until requested.` : allSyllabusTopicsComplete ? "Your syllabus progress is complete for the currently available topics. Keep it fresh with question practice." : "Choose a topic in the syllabus first, then open its questions from the topic workbench."}</p><button onClick={() => setPage("papers", { subject_id: suggestedTopic?.subject_id ?? suggestedSubject?.id ?? null, topic_id: suggestedTopic?.id ?? null })}>{suggestedTopic ? "Practice this topic" : "Open Question Lab"}<ArrowRight size={15} /></button></article>
        <article className="fresh-next-step-card next-step-organize"><div className="fresh-next-step-top"><span className="fresh-next-step-icon"><CalendarClock size={18} /></span><Eyebrow>03 / STAY ORGANISED</Eyebrow></div><h3>{deadlinesLoading && !deadlines.length ? "Checking your commitments…" : deadlinesError ? "Commitments unavailable" : due[0] ? due[0].title : sessions[0] ? sessions[0].title : "Plan your next session"}</h3><p>{deadlinesError ? "AcadBud could not confirm the latest deadlines. Open the commitments view to retry." : due[0] ? `${dueMeta(due[0]).label}${deadlinesStale ? " · last loaded" : ""} · review what needs attention next.` : sessions[0] ? `${dateLabel(sessions[0].scheduled_for)} · your next planned study session.` : deadlinesLoading || studyPlanLoading ? "Checking the latest dates and planned work." : "Nothing is currently scheduled. Create a session when you are ready."}</p><button onClick={() => setPage(due[0] || deadlinesLoading || deadlinesError ? "deadlines" : "planner")}>{due[0] || deadlinesLoading || deadlinesError ? "Review commitments" : sessions[0] ? "Open study calendar" : "Plan a session"}<ArrowRight size={15} /></button></article>
      </div>
    </Surface>
    <QuizDashboardCard workspaceApi={w.workspaceApi} setPage={setPage} />
    <div className="fresh-student-grid"><Surface className="fresh-agenda-board"><div className="fresh-section-title"><div><Eyebrow>01 / NEXT UP</Eyebrow><h2>Upcoming commitments</h2><p>Urgency first, so important work stays visible.</p></div><Action variant="quiet" onClick={() => setPage("deadlines")}>View all <ArrowRight size={15} /></Action></div>{deadlinesLoading ? <p className="fresh-status-copy" role="status">Loading commitments…</p> : deadlinesError ? <BlankSlate icon={CircleAlert} title="Commitments unavailable" body="The request failed, so this list cannot be treated as clear." action={<Action variant="outline" onClick={() => { void retryDeadlines().catch(() => {}); }}>Retry commitments <RefreshCw size={14} /></Action>} /> : due.slice(0, 4).map((item) => <DeadlineLine key={item.id} item={item} subjects={subjects} onToggle={toggleDeadline} />)}{!deadlinesLoading && !deadlinesError && !due.length && <BlankSlate icon={CalendarClock} title="Nothing urgent right now" body="Add a personal reminder when something needs your attention." action={<Action variant="outline" onClick={() => setPage("deadlines")}><Plus size={15} /> Add a deadline</Action>} />}<div className="fresh-board-footer"><span>Keep deadlines and study sessions separate.</span><button onClick={() => setPage("planner")}>Plan a session <ArrowUpRight size={14} /></button></div></Surface>
      <Surface className="fresh-week-board"><div className="fresh-section-title"><div><Eyebrow>02 / PLANNER</Eyebrow><h2>Study queue</h2><p>The next tasks you chose to schedule.</p></div><Action variant="icon" title="Open planner" onClick={() => setPage("planner")}><ArrowUpRight size={16} /></Action></div>{sessions.slice(0, 4).map((item, index) => <div className="fresh-session-line" key={item.id}><div className={`fresh-session-index index-${index % 4}`}>{String(index + 1).padStart(2, "0")}</div><div className="fresh-session-copy"><b>{item.title}</b><span>{dateLabel(item.scheduled_for)} · {item.duration_minutes ? `${item.duration_minutes} min` : item.priority === 1 ? "High priority" : "Planned"}</span></div><span className="fresh-session-state">Queued</span></div>)}{studyPlanLoading && !studyPlan.length ? <p className="fresh-status-copy" role="status">Loading the planner…</p> : studyPlanError && !studyPlan.length ? <BlankSlate icon={CircleAlert} title="Study plan unavailable" body="AcadBud could not verify your upcoming sessions." action={<Action variant="outline" onClick={() => { void retryPlan().catch(() => {}); }}>Retry planner <RefreshCw size={14} /></Action>} /> : !sessions.length ? <BlankSlate icon={CalendarDays} title="Your planner is open" body="Create a session or generate a plan from your syllabus." action={<Action variant="outline" onClick={() => setPage("planner")}>Open planner <ArrowRight size={14} /></Action>} /> : null}<button className="fresh-full-row-action" onClick={() => setPage("planner")}>Open weekly agenda <ArrowRight size={15} /></button></Surface></div>
    <div className="fresh-student-grid lower"><Surface className="fresh-course-board"><div className="fresh-section-title"><div><Eyebrow>03 / YOUR COURSES</Eyebrow><h2>Pick up where you left off</h2><p>Subject progress is based on available topics and confirmed completion.</p></div><Action variant="quiet" onClick={() => setPage("subjects")}>All subjects <ArrowRight size={15} /></Action></div>{progressSubjects.length ? <div className="fresh-course-list">{progressSubjects.slice(0, 6).map((subject, index) => <button key={subject.id ?? subject.name} className="fresh-course-row" onClick={() => setPage("subjects", { subject_id: subject.id, topic_id: null })}><span className={`fresh-course-symbol symbol-${index % 4}`}>{String(index + 1).padStart(2, "0")}</span><span className="fresh-course-name"><b>{subject.name}</b><small>{subject.total == null ? `${subject.code || "Subject"} · progress unavailable` : subject.total === 0 ? `${subject.code || "Subject"} · no topics available` : `${subject.code || "Subject"} · ${subject.done == null ? "—" : subject.done}/${subject.total} topics`}</small>{subject.percent == null || !subject.total ? null : <ProgressLine value={subject.percent} label={`${subject.name} completion`} />}</span><strong className="fresh-course-percent">{subject.percent == null || !subject.total ? "—" : `${subject.percent}%`}</strong><ArrowUpRight size={15} /></button>)}</div> : catalogueLoading ? <div className="fresh-loading-panel" role="status" aria-live="polite"><div className="fresh-loading-lines" aria-hidden="true"><span /><span /><span /></div><p>Loading your authorized syllabus…</p></div> : catalogueError && !subjects.length ? <BlankSlate icon={CircleAlert} title="Syllabus catalogue unavailable" body="The request failed, so AcadBud cannot confirm which subjects are available." action={<Action variant="outline" onClick={() => { void retryCatalogue().catch(() => {}); }}>Retry catalogue <RefreshCw size={14} /></Action>} /> : <BlankSlate icon={BookOpen} title="No subjects available yet" body="No subjects are currently available in this catalogue." action={<Action variant="outline" onClick={() => setPage("subjects")}>Browse syllabus <ArrowRight size={14} /></Action>} />}</Surface>
      <Surface className="fresh-signal-board"><div className="fresh-section-title"><div><Eyebrow>04 / PAPER SIGNALS</Eyebrow><h2>Topics to revisit</h2><p>Only verified topic-frequency data is shown.</p></div><Action variant="icon" title="Explore PYQs" onClick={() => setPage("papers")}><ArrowUpRight size={16} /></Action></div>{currentFrequency.loading ? <div className="fresh-loading-panel fresh-loading-panel-compact" role="status" aria-live="polite"><div className="fresh-loading-lines" aria-hidden="true"><span /><span /></div><p>Checking available official paper data…</p></div> : currentFrequency.failed === currentFrequency.requested && currentFrequency.requested > 0 ? <BlankSlate icon={CircleAlert} title="Paper signals unavailable" body="Frequency requests failed. AcadBud is not treating the missing results as an empty dataset." action={<Action variant="outline" onClick={() => setFrequencyRetryToken((value) => value + 1)}><RefreshCw size={14} /> Retry frequency</Action>} /> : currentFrequency.topics.length ? <>{currentFrequency.failed > 0 && <p className="fresh-muted-note" role="status">Some subject frequency data could not be loaded; these verified signals may be incomplete.</p>}{currentFrequency.topics.map((topic) => <button className="fresh-topic-signal" key={`${topic.subject_id}-${topic.topic_id}`} onClick={() => setPage("papers", { subject_id: topic.subject_id, topic_id: topic.topic_id })}><span><b>{topic.name}</b><small>{topic.subject_name}</small></span><strong>{topic.papers_with_topic}<small>/{topic.total}</small></strong><ArrowUpRight size={14} /></button>)}</> : <BlankSlate icon={FileQuestion} title="No verified signals yet" body={currentFrequency.failed > 0 ? "No verified signal could be confirmed because some frequency requests failed." : "Topics appear here only when official paper-frequency information is available."} action={<Action variant="outline" onClick={() => setPage("papers")}>Browse questions <ArrowRight size={14} /></Action>} />}<div className="fresh-recent-updates"><Eyebrow>CLASS WIRE</Eyebrow>{announcementsLoading ? <p role="status">Loading announcements…</p> : announcementsError ? <p className="fresh-inline-error" role="alert">Updates could not be loaded. <button onClick={() => { void retryAnnouncements().catch(() => {}); }}>Retry</button></p> : announcements.length ? announcements.slice(0, 2).map((item) => <div key={item.id}><span>{dateLabel(item.published_at || item.created_at)}</span><b>{item.title}</b></div>) : <p>No published updates yet.</p>}<button onClick={() => setPage("announcements")}>Open class wire <ArrowRight size={14} /></button></div></Surface></div>
  </div>;
}
function DeadlineLine({ item, subjects, onToggle, onEdit, onDelete, canEdit = false }) {
  const meta = dueMeta(item);
  const subject = subjects.find((s) => String(s.id) === String(item.subject_id));
  return <article className={`fresh-deadline-line urgency-${meta.tone}`}><div className="fresh-date-block"><small>{item.due_date ? new Date(`${item.due_date}T12:00:00`).toLocaleDateString("en-IN", { month: "short" }) : "DATE"}</small><strong>{item.due_date ? new Date(`${item.due_date}T12:00:00`).getDate() : "—"}</strong></div><div className="fresh-deadline-copy"><b>{item.title}</b><span>{subject?.name || item.type || "Personal reminder"} · {item.source === "class" || item.cohort_id ? "Class deadline" : "Personal"}</span>{canEdit && <div className="fresh-deadline-actions"><Action variant="quiet" onClick={() => onEdit(item)} ariaLabel={`Edit personal reminder: ${item.title}`}><Pencil size={12} /> Edit</Action><Action variant="danger" onClick={() => onDelete(item)} ariaLabel={`Delete personal reminder: ${item.title}`}><Trash2 size={12} /> Delete</Action></div>}</div><Tag tone={meta.tone}>{meta.label}</Tag><button className={`fresh-round-check${item.done ? " is-checked" : ""}`} onClick={() => onToggle(item)} title={item.done ? "Mark incomplete" : "Mark complete"} aria-label={`${item.done ? "Mark incomplete" : "Mark complete"}: ${item.title}`}>{item.done ? <Check size={14} /> : null}</button></article>;
}

function FreshSyllabus({ w }) {
  const {
    subjects = [], selectedSubjectId, setSelectedSubjectId, selectedTopicId: routeTopicId, setSelectedTopicId, syllabus, frequency,
    progress = [], progressLoading, progressError, progressStale, loadProgress,
    toggleProgress, catalogueLoading, catalogueError, catalogueStale, retryCatalogue,
    syllabusLoading, syllabusError, syllabusStale, retrySyllabus, frequencyLoading, frequencyError, frequencyStale,
    retryFrequency, frequencyYears = 5, setFrequencyYears, setPage,
  } = w;
  const [unitId, setUnitId] = useState("");
  const [topicId, setTopicId] = useState(() => String(routeTopicId || ""));
  const currentTopicId = topicId || routeTopicId || "";
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [pendingTopics, setPendingTopics] = useState({});
  const [filterMotion, setFilterMotion] = useState(false);
  const [subjectTransitionKey, setSubjectTransitionKey] = useState(0);
  const [subjectTransitionPending, setSubjectTransitionPending] = useState(false);
  const [subjectTransitionActive, setSubjectTransitionActive] = useState(false);
  const [hasSwitchedSubject, setHasSwitchedSubject] = useState(false);
  const [topicTransitionActive, setTopicTransitionActive] = useState(false);
  const [animatedUnitId, setAnimatedUnitId] = useState("");
  const subjectTransitionTimerRef = useRef(null);
  const topicTransitionTimerRef = useRef(null);
  const unitExpansionTimerRef = useRef(null);
  const selected = subjects.find((s) => String(s.id) === String(selectedSubjectId));
  const subjectTransitionVisible = subjectTransitionActive;
  const progressKnown = !progressLoading && !progressError && !progressStale;
  const doneIds = new Set(progressKnown ? progress.filter((item) => item.done).map((item) => String(item.topic_id)) : []);
  const allTopics = topicsOf(syllabus);
  const activeTopic = allTopics.find((topic) => String(topic.id) === String(topicId));
  const previousSubjectId = useRef(selectedSubjectId);
  useEffect(() => {
    if (String(previousSubjectId.current ?? "") === String(selectedSubjectId ?? "")) return;
    previousSubjectId.current = selectedSubjectId;
    setUnitId("");
    setTopicId(String(routeTopicId || ""));
    setQuery("");
    setFilter("all");
    setPendingTopics({});
    setAnimatedUnitId("");
    setTopicTransitionActive(false);
    if (topicTransitionTimerRef.current) {
      window.clearTimeout(topicTransitionTimerRef.current);
      topicTransitionTimerRef.current = null;
    }
    if (unitExpansionTimerRef.current) {
      window.clearTimeout(unitExpansionTimerRef.current);
      unitExpansionTimerRef.current = null;
    }
  }, [selectedSubjectId]);
  useEffect(() => {
    if (!progressKnown && filter !== "all") setFilter("all");
  }, [progressKnown, filter]);
  const previousFilterContextRef = useRef({ selectedSubjectId, query, filter });
  useEffect(() => {
    const previous = previousFilterContextRef.current;
    const subjectChanged = String(previous.selectedSubjectId ?? "") !== String(selectedSubjectId ?? "");
    const filterChanged = previous.query !== query || previous.filter !== filter;
    previousFilterContextRef.current = { selectedSubjectId, query, filter };

    // Subject changes have their own single stage transition. Do not also
    // animate the filter rail just because the subject reset clears filters.
    if (subjectChanged || !filterChanged || subjectTransitionVisible) {
      if (subjectChanged || subjectTransitionVisible) setFilterMotion(false);
      return undefined;
    }
    setFilterMotion(false);
    const startTimer = window.setTimeout(() => setFilterMotion(true), 140);
    const stopTimer = window.setTimeout(() => setFilterMotion(false), 560);
    return () => {
      window.clearTimeout(startTimer);
      window.clearTimeout(stopTimer);
    };
  }, [query, filter, selectedSubjectId, subjectTransitionVisible]);

  useLayoutEffect(() => {
    if (!subjectTransitionPending || syllabusLoading) return undefined;
    setSubjectTransitionPending(false);
    if (syllabusError || !selected) return undefined;

    if (subjectTransitionTimerRef.current) window.clearTimeout(subjectTransitionTimerRef.current);
    setSubjectTransitionActive(true);
    setSubjectTransitionKey((current) => current + 1);
    subjectTransitionTimerRef.current = window.setTimeout(() => {
      setSubjectTransitionActive(false);
      subjectTransitionTimerRef.current = null;
    }, 380);
    return undefined;
  }, [subjectTransitionPending, selectedSubjectId, selected, syllabus, syllabusLoading, syllabusError]);

  useEffect(() => () => {
    if (subjectTransitionTimerRef.current) window.clearTimeout(subjectTransitionTimerRef.current);
    if (topicTransitionTimerRef.current) window.clearTimeout(topicTransitionTimerRef.current);
    if (unitExpansionTimerRef.current) window.clearTimeout(unitExpansionTimerRef.current);
  }, []);
  const visibleUnits = (syllabus?.units || []).map((unit) => ({ ...unit, visibleTopics: (unit.topics || []).filter((topic) => {
    const done = doneIds.has(String(topic.id));
    const matchesQuery = `${topic.name} ${topic.code || ""} ${unit.title}`.toLowerCase().includes(query.toLowerCase().trim());
    return matchesQuery && (filter === "all" || (filter === "done" ? done : !done));
  }) })).filter((unit) => unit.visibleTopics.length || (!query && filter === "all"));
  const done = progressKnown ? allTopics.filter((topic) => doneIds.has(String(topic.id))).length : null;
  const p = progressKnown && allTopics.length ? percent(done, allTopics.length) : null;
  const chooseSubject = (value) => {
    const nextSubjectId = String(value ?? "");
    if (nextSubjectId === String(selectedSubjectId ?? "")) return;
    // Wait until the destination syllabus is ready, then run one coordinated
    // stage transition. Resetting the filter controls must not start a second one.
    if (subjectTransitionTimerRef.current) {
      window.clearTimeout(subjectTransitionTimerRef.current);
      subjectTransitionTimerRef.current = null;
    }
    if (topicTransitionTimerRef.current) {
      window.clearTimeout(topicTransitionTimerRef.current);
      topicTransitionTimerRef.current = null;
    }
    if (unitExpansionTimerRef.current) {
      window.clearTimeout(unitExpansionTimerRef.current);
      unitExpansionTimerRef.current = null;
    }
    setSubjectTransitionActive(false);
    setSubjectTransitionPending(true);
    setHasSwitchedSubject(true);
    setTopicTransitionActive(false);
    setAnimatedUnitId("");
    setSelectedSubjectId(value);
    setUnitId("");
    setTopicId("");
    setQuery("");
    setFilter("all");
  };
  useEffect(() => { if (syllabus && !unitId && syllabus.units?.length) setUnitId(String(syllabus.units[0].id)); }, [syllabus, unitId]);
  useEffect(() => {
    if (!routeTopicId || !syllabus) return;
    const requestedTopic = topicsOf(syllabus).find((topic) => String(topic.id) === String(routeTopicId));
    if (!requestedTopic) return;
    setTopicId(String(requestedTopic.id));
    setUnitId(String(requestedTopic.unit_id));
  }, [routeTopicId, syllabus]);
  const chooseTopic = (value) => {
    const nextTopicId = String(value ?? "");
    if (nextTopicId === String(topicId ?? "")) return;
    setTopicId(nextTopicId);
    setSelectedTopicId?.(nextTopicId);
    if (subjectTransitionPending || subjectTransitionVisible) {
      setTopicTransitionActive(false);
      return;
    }
    if (topicTransitionTimerRef.current) window.clearTimeout(topicTransitionTimerRef.current);
    setTopicTransitionActive(true);
    topicTransitionTimerRef.current = window.setTimeout(() => {
      setTopicTransitionActive(false);
      topicTransitionTimerRef.current = null;
    }, 480);
  };
  const chooseUnit = (value) => {
    const nextUnitId = String(value ?? "");
    if (nextUnitId !== String(unitId ?? "") && !subjectTransitionPending && !subjectTransitionVisible) {
      if (unitExpansionTimerRef.current) window.clearTimeout(unitExpansionTimerRef.current);
      setAnimatedUnitId(nextUnitId);
      unitExpansionTimerRef.current = window.setTimeout(() => {
        setAnimatedUnitId("");
        unitExpansionTimerRef.current = null;
      }, 480);
    } else {
      setAnimatedUnitId("");
    }
    setUnitId(nextUnitId);
    setTopicId("");
    if (routeTopicId) setSelectedTopicId?.("");
  };
  const navigateTopic = (topic) => {
    if (!topic) return;
    if (String(topic.unit_id) !== String(unitId)) {
      setUnitId(String(topic.unit_id));
      setAnimatedUnitId("");
    }
    chooseTopic(topic.id);
  };
  return <div className="fresh-workspace" data-workspace="syllabus-studio" data-subject-interacted={hasSwitchedSubject ? "true" : undefined}>
    <PageHeader page="subjects" title="Syllabus studio" description="The official sequence stays intact. Your progress is personal, and updates only after the server confirms them." actions={<div className="fresh-button-group"><Action variant="outline" onClick={() => setPage("papers", { subject_id: selectedSubjectId || null })}><FileQuestion size={16} /> Practice PYQs <ArrowUpRight size={15} /></Action><Action onClick={() => setPage("quiz-lab", { subject_id: selectedSubjectId || null, topic_id: currentTopicId || null })}><ListChecks size={16} /> {currentTopicId ? "Quiz this topic" : "Build a quiz"} <ArrowUpRight size={15} /></Action></div>} />
    <StaleDataNotices items={[
      { stale: catalogueStale, label: "subject catalogue", retry: retryCatalogue },
      { stale: syllabusStale, label: "selected syllabus", retry: retrySyllabus },
      { stale: progressStale, label: "syllabus progress", retry: loadProgress },
      { stale: frequencyStale, label: "PYQ frequency", retry: retryFrequency },
    ]} />
    <div className="fresh-syllabus-toolbar"><div className="fresh-context-current"><span className="fresh-context-mark"><Layers3 size={17} /></span><span><small>ACTIVE SUBJECT</small><b>{selected?.code ? `${selected.code} · ` : ""}{selected?.name || "Choose a subject"}</b></span></div><label className="fresh-mobile-subject"><span>Change subject</span><select value={selectedSubjectId || ""} onChange={(e) => chooseSubject(e.target.value)} aria-label="Choose syllabus subject"><option value="">Choose a subject</option>{subjects.map((s) => <option key={s.id} value={s.id}>{s.code ? `${s.code} · ` : ""}{s.name}</option>)}</select></label><span className="fresh-catalogue-count">{catalogueLoading && !subjects.length ? "Loading subjects…" : catalogueError && !subjects.length ? "Catalogue unavailable" : catalogueStale ? `${subjects.length} subjects · last loaded` : `${subjects.length} subjects in catalogue`}</span></div>
    <div className="fresh-syllabus-layout"><aside className="fresh-subject-rail"><div className="fresh-rail-heading"><Eyebrow>COURSE NAVIGATOR</Eyebrow><b>Subjects</b></div><div className="fresh-subject-rail-list">{subjects.map((subject, index) => <button key={subject.id} onClick={() => chooseSubject(String(subject.id))} className={String(subject.id) === String(selectedSubjectId) ? "active" : ""} aria-pressed={String(subject.id) === String(selectedSubjectId)}><span className={`fresh-course-symbol symbol-${index % 4}`}>{String(subject.code || subject.name || "S").slice(0, 2).toUpperCase()}</span><span><b>{subject.name}</b><small>{subject.code || "Course"}</small></span><ChevronRight size={14} /></button>)}</div></aside>
      <main className="fresh-syllabus-main"><div className={`fresh-syllabus-subject-stage${subjectTransitionVisible ? " is-subject-transitioning" : ""}`} key={subjectTransitionKey} data-subject-id={String(selectedSubjectId ?? "")}>
        {catalogueLoading && !subjects.length ? <Surface><div className="fresh-loading-panel" role="status" aria-live="polite"><div className="fresh-loading-lines" aria-hidden="true"><span /><span /><span /><span /></div><p>Loading your authorized subject catalogue…</p></div></Surface> : catalogueError && !subjects.length ? <Surface><BlankSlate icon={CircleAlert} title="Subject catalogue unavailable" body="The catalogue could not be loaded. Your existing academic context has not been changed." action={<Action variant="outline" onClick={() => { void retryCatalogue().catch(() => {}); }}>Try again <RefreshCw size={14} /></Action>} /></Surface> : !selected ? <Surface><BlankSlate icon={BookOpen} title="Choose a subject" body="Select one of your available subjects to explore the syllabus." /></Surface> : syllabusLoading && !syllabus ? <Surface><div className="fresh-loading-panel" role="status" aria-live="polite"><div className="fresh-loading-lines" aria-hidden="true"><span /><span /><span /><span /></div><p>Loading the selected syllabus…</p></div></Surface> : syllabusError && !syllabus ? <Surface><BlankSlate icon={CircleAlert} title="Syllabus unavailable" body="This subject's syllabus could not be loaded. Retry without losing your selected subject." action={<Action variant="outline" onClick={() => { void retrySyllabus().catch(() => {}); }}>Retry syllabus <RefreshCw size={14} /></Action>} /></Surface> : !syllabus ? <Surface><BlankSlate icon={BookOpen} title="Syllabus not available yet" body="No syllabus data is available for this subject." /></Surface> : <>
        <section className="fresh-course-overview"><div className="fresh-course-code-block"><span>{selected.code || "SUBJECT"}</span><strong>{String(selected.name || "Course").slice(0, 1).toUpperCase()}</strong></div><div className="fresh-course-overview-copy"><Eyebrow>CURRICULUM MAP</Eyebrow><h2>{selected.name}</h2><p>{syllabus.units?.length || 0} units <span>·</span> {allTopics.length} topics <span>·</span> {frequency?.total_papers ?? "—"} verified papers with topic mappings</p></div><div className="fresh-course-overview-score"><strong>{p == null ? "—" : `${p}%`}</strong><span>{p == null ? "progress unavailable" : "covered"}</span>{p == null ? <span className="fresh-progress-unavailable">{progressError ? "Progress could not be loaded." : allTopics.length === 0 ? "No topics available to measure progress." : "Progress is unavailable."}</span> : <ProgressLine value={p} label={`${selected.name} syllabus coverage`} />}</div></section>
        {progressError && <div className="fresh-message is-error" role="alert"><span>Your syllabus is available, but saved progress could not be loaded. Completion is not being treated as zero.</span><Action variant="outline" onClick={() => { void loadProgress().catch(() => {}); }}><RefreshCw size={14} /> Retry progress</Action></div>}
        <div className="fresh-syllabus-detail-grid"><section className="fresh-unit-navigator"><div className="fresh-section-title"><div><Eyebrow>IN OFFICIAL ORDER</Eyebrow><h2>Unit map</h2></div><Tag>{syllabus.units?.length || 0} units</Tag></div><label className="fresh-search"><Search size={16} /><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Find a unit or topic" aria-label="Search syllabus units and topics" /></label><div className="fresh-filter-rail" role="group" aria-label="Filter by completion">{[["all", `All ${allTopics.length}`], ["todo", progressKnown ? `To do ${allTopics.length - done}` : "To do —"], ["done", progressKnown ? `Completed ${done}` : "Completed —"]].map(([key, label]) => <button key={key} onClick={() => setFilter(key)} className={filter === key ? "active" : ""} aria-pressed={filter === key} disabled={key !== "all" && !progressKnown}>{label}</button>)}</div><div className={`fresh-unit-stack${filterMotion ? " is-updating" : ""}`}>{visibleUnits.map((unit) => { const topics = unit.topics || []; const unitDone = topics.filter((topic) => doneIds.has(String(topic.id))).length; return <section className={`fresh-unit-group fresh-syllabus-unit-enter${String(unit.id) === String(unitId) ? " selected" : ""}`} key={unit.id}><button className="fresh-unit-head" onClick={() => chooseUnit(unit.id)} aria-expanded={String(unit.id) === String(unitId)} aria-controls={String(unit.id) === String(unitId) ? `fresh-unit-topics-${unit.id}` : undefined}><span className="fresh-unit-number">{String(unit.number).padStart(2, "0")}</span><span className="fresh-unit-heading"><b>{unit.title}</b><small>{!topics.length ? "No topics available" : progressKnown ? `${unitDone}/${topics.length} topics complete` : `Progress unavailable · ${topics.length} topics`}</small>{progressKnown && topics.length ? <ProgressLine value={percent(unitDone, topics.length)} label={`${unit.title} completion`} /> : null}</span><ChevronDown size={15} /></button>{String(unit.id) === String(unitId) && <div id={`fresh-unit-topics-${unit.id}`} className={`fresh-unit-topics${String(animatedUnitId) === String(unitId) ? " fresh-syllabus-topics-expand" : ""}`} key={`topics-${unit.id}`}>{unit.visibleTopics.map((topic) => <button key={topic.id} className={`fresh-topic-choice${String(topic.id) === String(topicId) ? " active" : ""}`} aria-pressed={String(topic.id) === String(topicId)} onClick={() => chooseTopic(topic.id)}><span className={`fresh-topic-check${doneIds.has(String(topic.id)) ? " is-done" : ""}`}>{doneIds.has(String(topic.id)) ? <Check size={12} /> : null}</span><span><b>{topic.name}</b><small>{topic.code || "Topic"}</small></span>{pendingTopics[String(topic.id)] ? <span className="fresh-mini-spinner" /> : <ArrowUpRight size={13} />}</button>)}{!unit.visibleTopics.length && <p className="fresh-muted-note">{(unit.topics || []).length ? "No topics match the current filters." : "No topics are available in this unit yet."}</p>}</div>}</section>; })}{!visibleUnits.length && <BlankSlate icon={Search} title="No matching topics" body="Change the search or completion filter to see more of the syllabus." action={<Action variant="quiet" onClick={() => { setQuery(""); setFilter("all"); }}>Clear filters</Action>} />}</div></section>
        <section className={`fresh-topic-workbench fresh-topic-workbench-interaction${topicTransitionActive && !subjectTransitionVisible ? " is-topic-changing" : ""}`}>{activeTopic ? <><div className="fresh-topic-workbench-top"><span className="fresh-topic-counter">UNIT {String(activeTopic.unit_number ?? "—").padStart(2, "0")}</span><span key={`${activeTopic.id}-${!progressKnown ? "unknown" : doneIds.has(String(activeTopic.id)) ? "done" : "todo"}`} className="fresh-topic-status fresh-topic-status-feedback">{!progressKnown ? <>Progress unavailable</> : doneIds.has(String(activeTopic.id)) ? <><CheckCircle2 size={14} /> Completed</> : <>○ Not marked complete</>}</span></div><Eyebrow>{activeTopic.code || "TOPIC DETAIL"}</Eyebrow><h2>{activeTopic.name}</h2><p className="fresh-topic-path">{activeTopic.unit_title} <span>/</span> {selected.name}</p><div className="fresh-topic-description">{activeTopic.description || activeTopic.summary || activeTopic.overview || "No official topic description is available in this catalogue. Use the topic code and unit to match your course notes."}</div><div className="fresh-topic-info-grid"><div><small>PYQ frequency</small><strong>{frequency?.topics?.find((row) => String(row.topic_id) === String(activeTopic.id))?.frequency_available ? frequency.topics.find((row) => String(row.topic_id) === String(activeTopic.id)).papers_with_topic : "—"}</strong><span>{frequency?.topics?.some((row) => String(row.topic_id) === String(activeTopic.id) && row.frequency_available) ? "verified paper appearances" : "frequency unavailable"}</span></div><div><small>Topic progress</small><strong>{progressKnown ? (doneIds.has(String(activeTopic.id)) ? "Complete" : "To do") : "Unavailable"}</strong><span>{progressKnown ? "Personal syllabus tracking" : "Could not confirm saved progress"}</span></div></div><div className="fresh-topic-work-actions"><Action disabled={!progressKnown || Boolean(pendingTopics[String(activeTopic.id)])} onClick={async () => { const next = !doneIds.has(String(activeTopic.id)); setPendingTopics((current) => ({ ...current, [activeTopic.id]: true })); try { await toggleProgress(activeTopic, next); } finally { setPendingTopics((current) => { const updated = { ...current }; delete updated[activeTopic.id]; return updated; }); } }}>{pendingTopics[String(activeTopic.id)] ? "Saving progress…" : !progressKnown ? "Progress unavailable" : doneIds.has(String(activeTopic.id)) ? "Mark as not completed" : <><Check size={16} /> Mark topic complete</>}</Action><Action variant="outline" onClick={() => setPage("papers", { subject_id: selectedSubjectId, topic_id: activeTopic.id })}><FileQuestion size={16} /> Practice this topic <ArrowUpRight size={15} /></Action><Action variant="quiet" onClick={() => { const aiContext = createTopicStudyContext({ subject: selected, unitTitle: activeTopic.unit_title, topic: activeTopic }); w.openStudyCompanionWithContext?.(aiContext); }}><Sparkles size={15} /> Study this topic with AI</Action></div><p className="fresh-data-note">Progress is refreshed from the server after each change. Missing frequency data is shown as unavailable, not zero.</p>{allTopics.length > 1 && <div className="fresh-next-topic"><button disabled={allTopics.findIndex((topic) => String(topic.id) === String(activeTopic.id)) <= 0} onClick={() => { const index = allTopics.findIndex((topic) => String(topic.id) === String(activeTopic.id)); navigateTopic(allTopics[index - 1]); }}><ChevronLeft size={15} /> Previous</button><button onClick={() => { const index = allTopics.findIndex((topic) => String(topic.id) === String(activeTopic.id)); navigateTopic(allTopics[index + 1]); }} disabled={allTopics.findIndex((topic) => String(topic.id) === String(activeTopic.id)) >= allTopics.length - 1}>Next topic <ChevronRight size={15} /></button></div>}</> : <BlankSlate icon={BookOpen} title="Select a topic to begin" body="Choose a unit on the left, then open a topic to see its metadata, progress and related question workflow." />}</section></div>
        <FreshFrequencyPanel topics={allTopics} frequency={frequency} loading={frequencyLoading} error={frequencyError} years={frequencyYears} onYearsChange={setFrequencyYears} onRetry={retryFrequency} />
      </>}
      </div></main></div>
  </div>;
}

function FreshPYQs({ w }) {
  const {
    subjects = [], selectedSubjectId, setSelectedSubjectId, syllabus, frequency,
    topicRows = [], selectedTopicId, setSelectedTopicId, paperCategory, setPaperCategory,
    practiceColleges = [], selectedPracticeCollege, setSelectedPracticeCollege,
    questions = [], questionsLoading, questionsError, questionsStale, retryQuestions,
    practiceCollegesLoading, practiceCollegesError, practiceCollegesStale, retryPracticeColleges,
    catalogueLoading, catalogueError, catalogueStale, retryCatalogue,
    syllabusLoading, syllabusError, syllabusStale, retrySyllabus,
    frequencyStale, bookmarks = [], toggleBookmark, revealAnswer, setPage, user, recordPracticeAttempt, workspaceApi,
  } = w;
  const [query, setQuery] = useState("");
  const [year, setYear] = useState("all");
  const [order, setOrder] = useState("syllabus");
  const [questionOrder, setQuestionOrder] = useState("newest");
  const [answers, setAnswers] = useState({});
  const [busyAnswers, setBusyAnswers] = useState({});
  const [busyBookmarks, setBusyBookmarks] = useState({});
  const [answerErrors, setAnswerErrors] = useState({});
  const [resultsMotion, setResultsMotion] = useState(false);
  const [questionViewMode, setQuestionViewMode] = useState("browse");
  const [practiceIndex, setPracticeIndex] = useState(0);
  const [practiceSelections, setPracticeSelections] = useState({});
  const [practiceDrafts, setPracticeDrafts] = useState({});
  const [practiceChecked, setPracticeChecked] = useState({});
  const [practiceAttemptScope, setPracticeAttemptScope] = useState("");
  const [practiceResults, setPracticeResults] = useState({});
  const [practiceHistoryLoading, setPracticeHistoryLoading] = useState(false);
  const [practiceHistoryError, setPracticeHistoryError] = useState("");
  const practiceStorageKey = practiceAttemptStorageKey({ userId: user?.id ?? user?.user_id ?? user?.email, subjectId: selectedSubjectId, topicId: selectedTopicId, category: paperCategory });
  const currentPracticeSelections = practiceAttemptScope === practiceStorageKey ? practiceSelections : {};
  const currentPracticeDrafts = practiceAttemptScope === practiceStorageKey ? practiceDrafts : {};
  useEffect(() => {
    const restored = readPracticeAttempts(practiceStorageKey);
    setPracticeSelections(restored.selections);
    setPracticeDrafts(restored.drafts);
    setPracticeChecked({});
    setPracticeAttemptScope(practiceStorageKey);
  }, [practiceStorageKey]);
  useEffect(() => {
    if (!practiceStorageKey || practiceAttemptScope !== practiceStorageKey) return;
    writePracticeAttempts(practiceStorageKey, practiceSelections, practiceDrafts);
  }, [practiceStorageKey, practiceAttemptScope, practiceSelections, practiceDrafts]);
  useEffect(() => {
    if (!selectedTopicId || !workspaceApi?.practiceAttempts?.list) {
      setPracticeResults({});
      setPracticeHistoryLoading(false);
      setPracticeHistoryError("");
      return undefined;
    }
    let live = true;
    setPracticeResults({});
    setPracticeHistoryLoading(true);
    setPracticeHistoryError("");
    workspaceApi.practiceAttempts.list({ topicId: selectedTopicId, category: paperCategory, limit: 100, offset: 0 })
      .then((response) => {
        if (!live) return;
        const latest = {};
        const counts = {};
        // The API is newest-first, so the first item is the latest outcome.
        for (const attempt of response?.items || []) {
          const key = String(attempt.question_id);
          counts[key] = (counts[key] || 0) + 1;
          if (!latest[key]) latest[key] = attempt;
        }
        for (const [key, attempt] of Object.entries(latest)) latest[key] = { ...attempt, attempt_count: Number(attempt.attempt_count || counts[key] || 1) };
        setPracticeResults(latest);
      })
      .catch((error) => { if (live) setPracticeHistoryError(error?.message || "Previous practice history could not be loaded."); })
      .finally(() => { if (live) setPracticeHistoryLoading(false); });
    return () => { live = false; };
  }, [selectedTopicId, paperCategory, workspaceApi]);
  const resultsMotionInitialRef = useRef(true);
  const topic = topicRows.find((item) => String(item.id) === String(selectedTopicId));
  const topicFrequency = frequency?.topics?.find((item) => String(item.topic_id) === String(selectedTopicId));
  const orderedTopics = useMemo(() => [...topicRows].sort((a, b) => {
    const af = frequency?.topics?.find((item) => String(item.topic_id) === String(a.id));
    const bf = frequency?.topics?.find((item) => String(item.topic_id) === String(b.id));
    const av = Boolean(af?.frequency_available && af?.papers_with_topic != null);
    const bv = Boolean(bf?.frequency_available && bf?.papers_with_topic != null);
    if (av !== bv) return av ? -1 : 1;
    if (av && bv && af.papers_with_topic !== bf.papers_with_topic) return bf.papers_with_topic - af.papers_with_topic;
    return topicRows.indexOf(a) - topicRows.indexOf(b);
  }), [topicRows, frequency]);
  const years = useMemo(() => getQuestionYears(questions), [questions]);
  const visibleQuestions = useMemo(
    () => filterAndSortQuestions(questions, { year, query, order: questionOrder }),
    [questions, year, query, questionOrder],
  );
  useEffect(() => {
    if (resultsMotionInitialRef.current) {
      resultsMotionInitialRef.current = false;
      return undefined;
    }
    setResultsMotion(false);
    const startTimer = window.setTimeout(() => setResultsMotion(true), 140);
    const stopTimer = window.setTimeout(() => setResultsMotion(false), 720);
    return () => {
      window.clearTimeout(startTimer);
      window.clearTimeout(stopTimer);
    };
  }, [query, year, questionOrder, selectedTopicId, paperCategory]);
  useEffect(() => {
    setPracticeIndex(0);
  }, [selectedSubjectId, selectedTopicId, query, year, questionOrder, paperCategory]);

  const setSubject = (value) => {
    setSelectedSubjectId(value);
    setSelectedTopicId("");
    setYear("all");
    setQuery("");
    setQuestionOrder("newest");
    setPracticeIndex(0);
  };

  async function toggleAnswer(item) {
    const key = String(item.id);
    if (answers[key]) {
      setAnswers((state) => { const next = { ...state }; delete next[key]; return next; });
      setPracticeChecked((state) => ({ ...state, [key]: false }));
      return;
    }
    if (busyAnswers[key]) return;
    setBusyAnswers((state) => ({ ...state, [key]: true }));
    setAnswerErrors((state) => ({ ...state, [key]: "" }));
    try {
      const result = await revealAnswer(item.id);
      setAnswers((state) => ({ ...state, [key]: result }));
    } catch (error) {
      setAnswerErrors((state) => ({ ...state, [key]: error.message || "Could not load the verified answer." }));
    } finally {
      setBusyAnswers((state) => ({ ...state, [key]: false }));
    }
  }

  async function checkPracticeAnswer(item) {
    if (!item) return;
    const key = String(item.id);
    const selectedKeys = currentPracticeSelections[key] || [];
    const writtenAttempt = String(currentPracticeDrafts[key] || "").trim();
    const canSelectOptions = Array.isArray(item.options) && item.options.length > 0;
    const hasAttempt = canSelectOptions ? selectedKeys.length > 0 : Boolean(writtenAttempt);
    if (!hasAttempt || busyAnswers[key]) return;
    setAnswerErrors((state) => ({ ...state, [key]: "" }));
    setBusyAnswers((state) => ({ ...state, [key]: true }));
    try {
      // The server persists the attempt and grades only against explicitly
      // verified answer keys. Do not trust a client-computed score.
      const recorded = await recordPracticeAttempt({
        question_id: Number(item.id),
        selected_option_keys: canSelectOptions ? selectedKeys : null,
        submitted_answer: canSelectOptions ? null : writtenAttempt,
      });
      setPracticeResults((state) => ({
        ...state,
        [key]: { ...recorded, attempt_count: Number(recorded.attempt_count || (Number(state[key]?.attempt_count || 0) + 1)) },
      }));
      setPracticeChecked((state) => ({ ...state, [key]: true }));
      if (!answers[key]) {
        try {
          const answer = await revealAnswer(item.id);
          setAnswers((state) => ({ ...state, [key]: answer }));
        } catch (error) {
          setAnswerErrors((state) => ({ ...state, [key]: `Your attempt was saved, but the verified reference could not be loaded: ${error.message || "request failed"}` }));
        }
      }
    } catch (error) {
      setAnswerErrors((state) => ({ ...state, [key]: error.message || "Your attempt could not be saved. It remains available in this tab; retry when ready." }));
    } finally {
      setBusyAnswers((state) => ({ ...state, [key]: false }));
    }
  }

  async function toggleSavedQuestion(item) {
    const key = String(item.id);
    if (busyBookmarks[key]) return;
    setBusyBookmarks((state) => ({ ...state, [key]: true }));
    try { await toggleBookmark(item); }
    finally { setBusyBookmarks((state) => ({ ...state, [key]: false })); }
  }

  const hasActiveQuestionFilters = Boolean(query.trim()) || year !== "all" || questionOrder !== "newest" || (paperCategory === "practice" && Boolean(selectedPracticeCollege));
  const safePracticeIndex = Math.min(practiceIndex, Math.max(0, visibleQuestions.length - 1));
  const practiceQuestion = visibleQuestions[safePracticeIndex] || null;
  const practiceKey = practiceQuestion ? String(practiceQuestion.id) : "";
  const practiceSelected = currentPracticeSelections[practiceKey] || [];
  const practiceAnswer = answers[practiceKey];
  const practiceHasOptions = Array.isArray(practiceQuestion?.options) && practiceQuestion.options.length > 0;
  const practiceHasChoice = practiceHasOptions;
  const gradeablePracticeQuestion = practiceQuestion && (!practiceHasOptions || !isChoiceQuestion(practiceQuestion))
    ? { ...practiceQuestion, question_type: "descriptive" }
    : practiceQuestion;
  const serverOutcome = practiceResults[practiceKey]?.outcome;
  const practiceGrade = practiceChecked[practiceKey] ? {
    status: serverOutcome === "correct" ? "correct" : serverOutcome === "incorrect" ? "incorrect" : serverOutcome === "needs_review" ? "compare" : serverOutcome === "unverified" ? "unverified" : gradePracticeAttempt(gradeablePracticeQuestion, practiceAnswer, practiceSelected).status,
  } : null;
  const practiceHasAttempt = practiceHasChoice ? practiceSelected.length > 0 : Boolean(String(currentPracticeDrafts[practiceKey] || "").trim());
  const practiceSummary = summarizePracticeSet(visibleQuestions, practiceChecked, answers, currentPracticeSelections, currentPracticeDrafts, practiceResults);
  const hasPracticeProgress = practiceSummary.checked > 0;
  const hasLocalPracticeDrafts = Object.values(currentPracticeSelections).some((value) => Array.isArray(value) && value.length > 0)
    || Object.values(currentPracticeDrafts).some((value) => Boolean(String(value || "").trim()));
  const savedForCurrentTopic = bookmarks.filter((item) => String(item.topic_id ?? "") === String(selectedTopicId ?? "")).length;
  function clearCurrentPracticeAttempts() {
    if (!practiceStorageKey || !window.confirm("Clear unsubmitted selections and written drafts for this topic in this browser? Submitted practice history saved to your account will remain.")) return;
    clearPracticeAttempts(practiceStorageKey);
    setPracticeSelections({});
    setPracticeDrafts({});
    setPracticeChecked({});
    setPracticeIndex(0);
  }

  return <div className="fresh-workspace fresh-question-lab-workspace" data-workspace="question-lab" data-question-view={questionViewMode}>
    <PageHeader page="papers" title="Question lab" description="Work from actual imported questions. Answers stay hidden until you explicitly reveal them." actions={<div className="fresh-question-page-actions">{selectedTopicId && <Action variant="outline" onClick={() => setPage("subjects", { subject_id: selectedSubjectId || null, topic_id: selectedTopicId })}><ArrowLeft size={15} /> Back to syllabus</Action>}<Action onClick={() => setPage("quiz-lab", { subject_id: selectedSubjectId || null, topic_id: selectedTopicId || null, category: paperCategory, search: query.trim() || null, exam_year: year === "all" ? null : year })}><ListChecks size={15} /> Build quiz from {selectedTopicId ? "topic" : "scope"}</Action><div className="fresh-mode-switch" role="group" aria-label="Question collection"><button className={paperCategory === "pyq" ? "active" : ""} onClick={() => setPaperCategory("pyq")} aria-pressed={paperCategory === "pyq"}>Official PYQs</button><button className={paperCategory === "practice" ? "active" : ""} onClick={() => setPaperCategory("practice")} aria-pressed={paperCategory === "practice"}>Practice bank</button></div></div>} />
    <StaleDataNotices items={[
      { stale: catalogueStale, label: "subject catalogue", retry: retryCatalogue },
      { stale: syllabusStale, label: "selected syllabus", retry: retrySyllabus },
      { stale: frequencyStale, label: "PYQ frequency", retry: w.retryFrequency },
      { stale: practiceCollegesStale, label: "practice-bank scope", retry: retryPracticeColleges },
      { stale: questionsStale, label: "question results", retry: retryQuestions },
    ]} />
    <div className="fresh-question-workspace">
      <aside className="fresh-question-sidebar">
        <div className="fresh-sidebar-block">
          <Eyebrow>01 / SUBJECT</Eyebrow>
          <label className="fresh-select-field"><span>Choose subject</span><select value={selectedSubjectId || ""} onChange={(event) => setSubject(event.target.value)}><option value="">Select subject</option>{subjects.map((subject) => <option key={subject.id} value={subject.id}>{subject.code ? `${subject.code} · ` : ""}{subject.name}</option>)}</select></label>
        </div>
        <div className="fresh-sidebar-block">
          <div className="fresh-section-title"><div><Eyebrow>02 / TOPIC INDEX</Eyebrow><h2>Find a topic</h2></div><Tag>{topicRows.length}</Tag></div>
          <label className="fresh-select-field"><span>Sort order</span><select value={order} onChange={(event) => setOrder(event.target.value)}><option value="syllabus">Official syllabus order</option><option value="frequency">Verified frequency first</option></select></label>
          <div className="fresh-topic-index">{(order === "frequency" ? orderedTopics : topicRows).map((item) => {
            const row = frequency?.topics?.find((entry) => String(entry.topic_id) === String(item.id));
            const selected = String(item.id) === String(selectedTopicId);
            return <button key={item.id} className={`fresh-topic-index-choice${selected ? " active" : ""}`} aria-pressed={selected} onClick={() => { setSelectedTopicId(String(item.id)); setQuery(""); setYear("all"); }}><span className="fresh-topic-index-unit">{String(item.unitNumber || "—").padStart(2, "0")}</span><span className="fresh-topic-index-copy"><b>{item.name}</b><small>{item.unitTitle || item.unit_title || "Syllabus topic"}</small></span>{order === "frequency" && <strong>{row?.frequency_available && row?.papers_with_topic != null ? row.papers_with_topic : "—"}</strong>}</button>;
          })}
          {!topicRows.length && (catalogueLoading || syllabusLoading) ? <div className="fresh-loading-panel" role="status" aria-live="polite"><div className="fresh-loading-lines" aria-hidden="true"><span /><span /><span /></div><p>Loading your authorized topics…</p></div> : !topicRows.length && catalogueError && !subjects.length ? <BlankSlate icon={CircleAlert} title="Subject catalogue unavailable" body="Your authorized subjects could not be loaded." action={<Action variant="outline" onClick={() => { void retryCatalogue().catch(() => {}); }}>Retry catalogue <RefreshCw size={14} /></Action>} /> : !topicRows.length && syllabusError ? <BlankSlate icon={CircleAlert} title="Topics unavailable" body="The selected subject's syllabus could not be loaded." action={<Action variant="outline" onClick={() => { void retrySyllabus().catch(() => {}); }}>Retry syllabus <RefreshCw size={14} /></Action>} /> : !topicRows.length ? <BlankSlate icon={BookOpen} title="No topics available" body="Topics will appear once a syllabus is available for this subject." /> : null}</div>
        </div>
      </aside>
      <main className="fresh-question-main">
        {topic ? <>
          <div className="fresh-question-topic-banner fresh-question-topic-banner-interaction" key={`question-topic-${topic.id}`}>
            <div><Eyebrow>{topic.code || "SELECTED TOPIC"} / UNIT {topic.unitNumber || "—"}</Eyebrow><h2>{topic.name}</h2><p>{topic.unitTitle || syllabus?.name || "Official syllabus topic"}</p></div>
            <div className="fresh-topic-frequency"><strong>{topicFrequency?.frequency_available && topicFrequency.papers_with_topic != null ? topicFrequency.papers_with_topic : "—"}</strong><span>{topicFrequency?.frequency_available ? "verified paper appearances" : "frequency unavailable"}</span></div>
          </div>
          <div className="fresh-question-controls">
            <label className="fresh-search"><Search size={16} /><input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search text, year or paper code" aria-label="Search questions" /></label>
            <label className="fresh-inline-select"><span>Year</span><select value={year} onChange={(event) => setYear(event.target.value)}><option value="all">All years</option>{years.map((value) => <option key={value} value={value}>{value}</option>)}</select></label>
            <label className="fresh-inline-select fresh-question-order"><span>Order</span><select value={questionOrder} onChange={(event) => setQuestionOrder(event.target.value)} aria-label="Sort questions"><option value="newest">Newest paper</option><option value="oldest">Oldest paper</option><option value="paper">Paper / question</option><option value="imported">Imported order</option></select></label>
            {paperCategory === "practice" && practiceColleges.length > 0 && <label className="fresh-inline-select"><span>College</span><select value={selectedPracticeCollege} onChange={(event) => setSelectedPracticeCollege(event.target.value)}><option value="">All colleges</option>{practiceColleges.map((college) => <option key={college} value={college}>{college}</option>)}</select></label>}
            <span className="fresh-result-count" role="status" aria-live="polite">{questionsLoading ? "Loading questions…" : questionsError ? "Questions unavailable" : questionsStale ? `${visibleQuestions.length} ${visibleQuestions.length === 1 ? "question" : "questions"} · last loaded` : `${visibleQuestions.length} ${visibleQuestions.length === 1 ? "question" : "questions"}`}</span>
            {hasActiveQuestionFilters && <Action className="fresh-filter-clear" variant="quiet" onClick={() => { setQuery(""); setYear("all"); setQuestionOrder("newest"); if (paperCategory === "practice") setSelectedPracticeCollege(""); }}><X size={14} /> Clear filters</Action>}
          </div>
          <div className="fresh-question-view-switch" role="group" aria-label="Question display mode">
            <div><Eyebrow>HOW DO YOU WANT TO STUDY?</Eyebrow><p>Browse the full list or focus on one question at a time.</p></div>
            <div className="fresh-mode-switch"><button className={questionViewMode === "browse" ? "active" : ""} onClick={() => setQuestionViewMode("browse")} aria-pressed={questionViewMode === "browse"}>Browse list</button><button className={questionViewMode === "practice" ? "active" : ""} onClick={() => setQuestionViewMode("practice")} aria-pressed={questionViewMode === "practice"}>Practice mode</button></div>
          </div>
          {paperCategory === "practice" && practiceCollegesLoading ? <div className="fresh-loading-panel" role="status" aria-live="polite"><div className="fresh-loading-lines" aria-hidden="true"><span /><span /><span /></div><p>Loading available practice-college filters…</p></div>
            : paperCategory === "practice" && practiceCollegesError ? <BlankSlate icon={CircleAlert} title="Practice bank unavailable" body="AcadBud could not load the practice-bank scope for this subject, so it has not assumed that the bank is empty." action={<Action variant="outline" onClick={() => { void retryPracticeColleges().catch(() => {}); }}>Retry practice bank <RefreshCw size={14} /></Action>} />
              : questionsLoading ? <div className="fresh-loading-panel" role="status" aria-live="polite"><div className="fresh-loading-lines" aria-hidden="true"><span /><span /><span /><span /></div><p>Loading verified question records…</p></div>
                : questionsError ? <BlankSlate icon={CircleAlert} title="Questions could not be loaded" body="Your topic and filters are unchanged. Retry the request when the connection or access issue is resolved." action={<Action variant="outline" onClick={() => { void retryQuestions().catch(() => {}); }}>Retry questions <RefreshCw size={14} /></Action>} />
                  : visibleQuestions.length ? questionViewMode === "practice" ? <section className="fresh-practice-mode" aria-label="Focused question practice">
                    <header className="fresh-practice-overview"><div><Eyebrow>FOCUSED PRACTICE</Eyebrow><h2>One question at a time</h2><p>Try it first. AcadBud only requests the verified answer after you check your attempt.</p><small className="fresh-practice-storage-note">Unsubmitted drafts stay in this browser tab. Submitted attempts are saved to your account; answer keys and solutions are never stored in practice history.</small></div><div className="fresh-practice-progress"><strong>Question {safePracticeIndex + 1} <span>of {visibleQuestions.length}</span></strong><ProgressLine value={percent(safePracticeIndex + 1, visibleQuestions.length)} label="Practice set progress" />{hasPracticeProgress && <small>Summary uses the latest saved outcome per question in this filtered set.</small>}</div></header>
                    <div className="fresh-practice-session-summary" aria-label="Practice attempt summary"><div><span>Attempted</span><strong>{practiceSummary.attempted}<small>/{practiceSummary.total}</small></strong></div><div><span>Checked</span><strong>{practiceSummary.checked}</strong></div><div className="is-positive"><span>Correct</span><strong>{practiceSummary.correct}</strong></div><div className="is-review"><span>Review</span><strong>{practiceSummary.incorrect + practiceSummary.needsReview}</strong></div>{practiceSummary.notChecked > 0 && <p>{practiceSummary.notChecked} attempt{practiceSummary.notChecked === 1 ? "" : "s"} still need checking.</p>}<div className="fresh-practice-summary-actions">{savedForCurrentTopic > 0 && <Action variant="quiet" onClick={() => setPage("bookmarks")}>Review saved questions ({savedForCurrentTopic}) <ArrowRight size={14} /></Action>}{hasLocalPracticeDrafts && practiceStorageKey && <Action variant="quiet" onClick={clearCurrentPracticeAttempts}><Trash2 size={13} /> Clear drafts</Action>}</div></div>
                    {practiceQuestion && <article className="fresh-practice-card" key={`practice-${practiceQuestion.id}`}>
                      <div className="fresh-practice-question-meta"><span className="fresh-question-entry-index">{String(safePracticeIndex + 1).padStart(2, "0")}<span>Q{practiceQuestion.question_no || safePracticeIndex + 1}</span></span><div className="fresh-question-meta-line"><Tag>{practiceQuestion.exam_year || "Year n/a"}</Tag><span>{String(practiceQuestion.exam_type || "Paper").replaceAll("-", " ")}</span>{practiceQuestion.paper_code && <span>{practiceQuestion.paper_code}</span>}<span>{practiceQuestion.marks ?? "—"} marks</span></div></div>{practiceHistoryLoading && <p className="fresh-practice-history-note" role="status">Loading previous attempts…</p>}{practiceHistoryError && <p className="fresh-practice-history-note is-error" role="status">{practiceHistoryError}</p>}{practiceResults[practiceKey] && !practiceChecked[practiceKey] && <p className="fresh-practice-history-note">Last recorded: {String(practiceResults[practiceKey].outcome || "unverified").replaceAll("_", " ")} · {practiceResults[practiceKey].attempt_count || 1} attempt{Number(practiceResults[practiceKey].attempt_count || 1) === 1 ? "" : "s"}</p>}
                      <MathContent as="div" className="fresh-question-text">{practiceQuestion.question_text || "Question text unavailable."}</MathContent>
                      {practiceQuestion.options?.length > 0 && <div className="fresh-practice-response-area"><fieldset className="fresh-practice-options"><legend>{isMultiChoiceQuestion(practiceQuestion) ? "Select all that apply" : "Choose one answer"}</legend>{practiceQuestion.options.map((option, index) => {
                        const optionKey = optionKeyForQuestion(option, index);
                        const selected = practiceSelected.includes(optionKey);
                        const isCorrect = Boolean(practiceGrade?.correctKeys?.includes(optionKey.toLocaleUpperCase()));
                        const inputType = isMultiChoiceQuestion(practiceQuestion) ? "checkbox" : "radio";
                        return <label key={optionKey} className={`fresh-practice-option${selected ? " is-selected" : ""}${isCorrect ? " is-correct" : ""}`}><input type={inputType} name={`practice-${practiceQuestion.id}`} value={optionKey} checked={selected} onChange={(event) => {
                          setPracticeSelections((state) => {
                            const before = state[practiceKey] || [];
                            const after = inputType === "radio" ? [optionKey] : event.target.checked ? [...before.filter((key) => key !== optionKey), optionKey] : before.filter((key) => key !== optionKey);
                            return { ...state, [practiceKey]: after };
                          });
                          setPracticeChecked((state) => ({ ...state, [practiceKey]: false }));
                          setAnswerErrors((state) => ({ ...state, [practiceKey]: "" }));
                        }} /><span className="fresh-practice-option-key">{optionKey}</span><span className="fresh-practice-option-copy"><MathContent>{option.text ?? String(option)}</MathContent></span>{isCorrect && <CheckCircle2 size={16} aria-label="Verified correct option" />}</label>;
                      })}</fieldset></div>}
                      {(!practiceQuestion.options || !practiceQuestion.options.length) && <label className="fresh-practice-written"><span>Your attempt <small>Submitted answers are saved to your account · not auto-graded</small></span><textarea rows={4} maxLength={8000} value={currentPracticeDrafts[practiceKey] || ""} onChange={(event) => { setPracticeDrafts((state) => ({ ...state, [practiceKey]: event.target.value })); setPracticeChecked((state) => ({ ...state, [practiceKey]: false })); setAnswerErrors((state) => ({ ...state, [practiceKey]: "" })); }} placeholder="Write your approach or answer before checking…" /></label>}
                      {practiceChecked[practiceKey] && <div className={`fresh-practice-feedback is-${practiceGrade?.status || "unverified"}`} role="status" aria-live="polite">
                        {practiceGrade?.status === "correct" ? <><CheckCircle2 size={17} /><span><b>Correct.</b> Your choice matches the verified answer key.</span></> : practiceGrade?.status === "incorrect" ? <><CircleAlert size={17} /><span><b>Not quite.</b> Compare your selection with the verified answer below.</span></> : practiceGrade?.status === "compare" ? <><BookOpen size={17} /><span><b>Compare your work.</b> Written responses are not automatically graded.</span></> : <><CircleAlert size={17} /><span><b>Cannot grade automatically.</b> A verified answer key is not available for this question; use any verified explanation below.</span></>}
                      </div>}
                      {answerErrors[practiceKey] && <p className="fresh-inline-error" role="alert">{answerErrors[practiceKey]}</p>}
                      {practiceChecked[practiceKey] && practiceAnswer && <section className="fresh-answer-reveal fresh-practice-answer-reveal"><Eyebrow>VERIFIED REFERENCE</Eyebrow>{practiceAnswer.answer_verified && practiceAnswer.correct_option_keys?.length > 0 && <p><b>Correct option{practiceAnswer.correct_option_keys.length === 1 ? "" : "s"}:</b> {practiceAnswer.correct_option_keys.join(", ")}</p>}{practiceAnswer.answer_verified && practiceAnswer.answer_text && <div><b>Answer</b><MathContent as="div">{practiceAnswer.answer_text}</MathContent></div>}{practiceAnswer.solution_verified && practiceAnswer.solution_text && <div><b>Solution</b><MathContent as="div">{practiceAnswer.solution_text}</MathContent></div>}{!practiceAnswer.answer_verified && !practiceAnswer.solution_verified && <p>No verified answer or solution is available for automatic checking yet.</p>}</section>}
                      <div className="fresh-practice-card-actions"><Action variant="outline" onClick={() => toggleSavedQuestion(practiceQuestion)} disabled={Boolean(busyBookmarks[practiceKey])}><Bookmark size={15} fill={bookmarks.some((item) => String(item.question_id) === practiceKey) ? "currentColor" : "none"} />{busyBookmarks[practiceKey] ? "Updating revision queue…" : bookmarks.some((item) => String(item.question_id) === practiceKey) ? "Saved for revision" : "Save for revision"}</Action><Action onClick={() => checkPracticeAnswer(practiceQuestion)} disabled={!practiceHasAttempt || Boolean(busyAnswers[practiceKey])}><Check size={15} />{busyAnswers[practiceKey] ? "Saving and checking…" : practiceChecked[practiceKey] ? "Check again" : "Check and save attempt"}</Action><Action variant="quiet" onClick={() => { const aiContext = createQuestionStudyContext({ question: practiceQuestion, subjectName: topic?.subjectName || subjects.find((item) => String(item.id) === String(selectedSubjectId))?.name, topicName: topic?.name, unitTitle: topic?.unitTitle || topic?.unit_title, sourcePage: "Question Lab", returnPage: "papers", returnQuery: { subject_id: selectedSubjectId || null, topic_id: selectedTopicId || null, category: paperCategory === "pyq" ? null : paperCategory } }); w.openStudyCompanionWithContext?.(aiContext); }}><Sparkles size={14} /> Ask Study Companion</Action></div>
                    </article>}
                    <nav className="fresh-practice-navigation" aria-label="Practice question navigation"><Action variant="outline" onClick={() => setPracticeIndex((index) => Math.max(0, index - 1))} disabled={safePracticeIndex <= 0}><ChevronLeft size={15} /> Previous</Action><span aria-live="polite">{safePracticeIndex + 1} / {visibleQuestions.length}</span><Action onClick={() => setPracticeIndex((index) => Math.min(visibleQuestions.length - 1, index + 1))} disabled={safePracticeIndex >= visibleQuestions.length - 1}>Next question <ChevronRight size={15} /></Action></nav>
                    {safePracticeIndex >= visibleQuestions.length - 1 && <p className="fresh-practice-end-note">End of this filtered set. Use the filters above to practise a different set of questions.</p>}
                  </section> : <div className={`fresh-question-stream fresh-question-stream-interaction${resultsMotion ? " is-updating" : ""}`} key={`questions-${topic.id}-${paperCategory}`}>{visibleQuestions.map((item, index) => {
                    const saved = bookmarks.some((bookmark) => String(bookmark.question_id) === String(item.id));
                    const answer = answers[String(item.id)];
                    return <article className="fresh-question-entry fresh-question-entry-interaction" key={item.id}><div className="fresh-question-entry-index">{String(index + 1).padStart(2, "0")}<span>Q{item.question_no || index + 1}</span></div><div className="fresh-question-entry-main"><div className="fresh-question-meta-line"><Tag>{item.exam_year || "Year n/a"}</Tag><span>{String(item.exam_type || "Paper").replaceAll("-", " ")}</span>{item.paper_code && <span>{item.paper_code}</span>}<span>{item.marks ?? "—"} marks</span></div><MathContent as="div" className="fresh-question-text">{item.question_text || "Question text unavailable."}</MathContent>{item.options?.length > 0 && <ol className="fresh-choice-list" type="A">{item.options.map((option, index) => <li key={option.key || index}><b>{option.key || String.fromCharCode(65 + index)}.</b> <MathContent>{option.text ?? String(option)}</MathContent></li>)}</ol>}{item.matrix_data?.length > 0 && <div className="fresh-matrix-table"><table><tbody>{item.matrix_data.map((row, rowIndex) => <tr key={rowIndex}>{row.map((cell, cellIndex) => <td key={cellIndex}><MathContent>{String(cell ?? "")}</MathContent></td>)}</tr>)}</tbody></table></div>}{item.image_url && <img className="fresh-question-diagram" src={String(item.image_url).startsWith("http") ? item.image_url : `${API}${item.image_url}`} alt="Question diagram" />}<div className="fresh-question-entry-actions"><Action variant={saved ? "sage" : "outline"} onClick={() => toggleSavedQuestion(item)} disabled={Boolean(busyBookmarks[String(item.id)])} ariaLabel={busyBookmarks[String(item.id)] ? "Updating revision queue" : saved ? "Remove question from revision queue" : "Save question for revision"}><Bookmark size={15} fill={saved ? "currentColor" : "none"} /> {busyBookmarks[String(item.id)] ? (saved ? "Removing…" : "Saving…") : saved ? "Saved for revision" : "Save for revision"}</Action><Action variant="quiet" onClick={() => toggleAnswer(item)} disabled={Boolean(busyAnswers[String(item.id)])} ariaExpanded={Boolean(answer)} ariaControls={`fresh-answer-${item.id}`}>{busyAnswers[String(item.id)] ? "Loading verified answer…" : answer ? "Hide answer" : "Reveal verified answer"}<ChevronDown size={15} /></Action></div>{answerErrors[String(item.id)] && <p className="fresh-inline-error" role="alert">{answerErrors[String(item.id)]}</p>}{answer && <section className="fresh-answer-reveal" id={`fresh-answer-${item.id}`}><Eyebrow>ANSWER KEY / SERVER RESPONSE</Eyebrow>{answer.answer_text ? <div><b>Verified answer</b><MathContent as="div">{answer.answer_text}</MathContent></div> : null}{answer.correct_option_keys?.length > 0 && <p><b>Correct option{answer.correct_option_keys.length > 1 ? "s" : ""}:</b> {answer.correct_option_keys.join(", ")}</p>}{answer.solution_text ? <div><b>Verified solution</b><MathContent as="div">{answer.solution_text}</MathContent></div> : null}{!answer.answer_verified && !answer.solution_verified && <p>No verified answer or solution is available yet.</p>}</section>}</div></article>;
                  })}</div> : <BlankSlate icon={FileQuestion} title={questions.length ? "No questions match" : "No questions available for this topic"} body={questions.length ? "Try another year or remove the search filter." : "This topic is part of the syllabus, but matching questions have not been imported."} action={(query || year !== "all") ? <Action variant="quiet" onClick={() => { setQuery(""); setYear("all"); }}>Clear filters</Action> : null} />}
        </> : catalogueLoading || syllabusLoading ? <div className="fresh-question-empty" role="status" aria-live="polite"><span className="fresh-large-symbol"><BookOpen size={26} /></span><Eyebrow>QUESTION LAB</Eyebrow><h2>Loading your syllabus…</h2><p>Authorized subjects and topics are being refreshed.</p></div> : syllabusError && !syllabus ? <div className="fresh-question-empty"><span className="fresh-large-symbol"><CircleAlert size={26} /></span><Eyebrow>QUESTION LAB</Eyebrow><h2>Topic index unavailable.</h2><p>The syllabus could not be loaded, so question availability cannot be determined yet.</p><Action variant="outline" onClick={() => { void retrySyllabus().catch(() => {}); }}>Retry syllabus <RefreshCw size={14} /></Action></div> : catalogueError && !subjects.length ? <div className="fresh-question-empty"><span className="fresh-large-symbol"><CircleAlert size={26} /></span><Eyebrow>QUESTION LAB</Eyebrow><h2>Subject catalogue unavailable.</h2><p>Your existing selection has been preserved. Try loading the catalogue again.</p><Action variant="outline" onClick={() => { void retryCatalogue().catch(() => {}); }}>Retry catalogue <RefreshCw size={14} /></Action></div> : <div className="fresh-question-empty"><span className="fresh-large-symbol"><FileQuestion size={26} /></span><Eyebrow>QUESTION LAB</Eyebrow><h2>Choose a topic to begin.</h2><p>Select a subject and then a topic from the index. AcadBud will show the available question records and metadata for that selection.</p><Action onClick={() => setPage("subjects", { subject_id: selectedSubjectId || null })}>Open syllabus <ArrowRight size={15} /></Action></div>}
      </main>
    </div>
  </div>;
}
function FreshDeadlines({ w }) {
  const { deadlines = [], deadlinesLoading, deadlinesError, deadlinesStale, retryDeadlines, officialDeadlinesUnavailable, officialDeadlinesError, subjects = [], context, pendingProposals = [], pendingProposalsLoading, pendingProposalsError, pendingProposalsStale, retryPendingProposals, addDeadline, toggleDeadline, proposeOfficialDeadline, createClassDeadline, decideDeadlineProposal, workspaceApi, runAction } = w;
  const [mode, setMode] = useState(""); const [editingDeadline, setEditingDeadline] = useState(null); const [filter, setFilter] = useState("open"); const [query, setQuery] = useState(""); const [month, setMonth] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1)); const [day, setDay] = useState("");
  async function saveEditedDeadline(event) {
    event.preventDefault();
    if (!editingDeadline) return;
    const form = new FormData(event.currentTarget);
    const saved = await runAction(async () => {
      await workspaceApi.deadlines.update(editingDeadline.id, {
        title: String(form.get("title") || "").trim(),
        type: String(form.get("type") || "assignment"),
        due_date: String(form.get("due_date") || ""),
        subject_id: form.get("subject_id") ? Number(form.get("subject_id")) : null,
        notes: String(form.get("notes") || "").trim() || null,
      });
      await retryDeadlines();
    }, "Personal reminder updated.");
    if (saved) setEditingDeadline(null);
  }
  async function deletePersonalDeadline(item) {
    if (!item || item.source !== "user" || item.owner_id == null) return;
    const confirmed = window.confirm(`Delete the personal reminder “${item.title}”? This cannot be undone.`);
    if (!confirmed) return;
    const deleted = await runAction(async () => {
      await workspaceApi.deadlines.remove(item.id);
      await retryDeadlines();
    }, "Personal reminder deleted.");
    if (deleted && String(editingDeadline?.id) === String(item.id)) setEditingDeadline(null);
  }
  const faculty = context?.faculty_assignments || [];
  const cohorts = [...new Map([...(context?.classes || []).filter((c) => c.role === "cr"), ...faculty.map((a) => ({ ...a, role: "faculty", cohort_id: a.cohort_id }))].map((c) => [String(c.cohort_id), c])).values()];
  const open = deadlines.filter((d) => !d.done); const overdue = open.filter((d) => daysAway(d.due_date) !== null && daysAway(d.due_date) < 0); const todayItems = open.filter((d) => daysAway(d.due_date) === 0);
  const visible = deadlines.filter((item) => {
    const m = dueMeta(item); const text = `${item.title} ${item.type} ${subjects.find((s) => String(s.id) === String(item.subject_id))?.name || ""}`.toLowerCase();
    return (filter === "open" ? !item.done : filter === "overdue" ? !item.done && m.tone === "urgent" && daysAway(item.due_date) < 0 : item.done) && text.includes(query.trim().toLowerCase());
  }).sort((a, b) => (daysAway(a.due_date) ?? 9999) - (daysAway(b.due_date) ?? 9999));
  const firstDate = new Date(month.getFullYear(), month.getMonth(), 1); const start = new Date(firstDate); start.setDate(1 - ((start.getDay() + 6) % 7)); const cal = Array.from({ length: 42 }, (_, i) => { const d = new Date(start); d.setDate(start.getDate() + i); return d; });
  return <div className="fresh-workspace" data-workspace="commitments"><PageHeader page="deadlines" title="Commitments" description="Personal reminders, shared deadlines, and proposals are tracked separately." actions={<div className="fresh-button-group"><Action variant="outline" onClick={() => { setEditingDeadline(null); setMode(mode === "personal" ? "" : "personal"); }}><Plus size={15} /> Personal</Action>{faculty.length > 0 && <Action variant="outline" onClick={() => { setEditingDeadline(null); setMode(mode === "class" ? "" : "class"); }}><Plus size={15} /> Class deadline</Action>}{(context?.classes || []).some((c) => c.role === "cr") && <Action variant="quiet" onClick={() => { setEditingDeadline(null); setMode(mode === "proposal" ? "" : "proposal"); }}><Plus size={15} /> Propose official</Action>}</div>} />
    <StaleDataNotices items={[
      { stale: deadlinesStale, label: "commitments", retry: retryDeadlines },
      { stale: pendingProposalsStale, label: "deadline proposals", retry: retryPendingProposals },
    ]} />
    <div className="fresh-metric-grid four"><Metric label="Still to do" value={deadlinesLoading ? "…" : deadlinesError ? "—" : open.length} note={deadlinesError ? "Could not load commitments" : "Open commitments"} icon={ListChecks} /><Metric label="Overdue" value={deadlinesLoading ? "…" : deadlinesError ? "—" : overdue.length} note="Needs attention" icon={CircleAlert} tone="clay" /><Metric label="Due today" value={deadlinesLoading ? "…" : deadlinesError ? "—" : todayItems.length} note="Current day" icon={Clock3} tone="tertiary" /><Metric label="Completed" value={deadlinesLoading ? "…" : deadlinesError ? "—" : deadlines.filter((d) => d.done).length} note="Marked done" icon={CheckCircle2} tone="quaternary" /></div>
    {officialDeadlinesUnavailable && <div className="fresh-message is-error" role="status"><span>{officialDeadlinesError || "Official class deadlines could not be loaded. Personal and shared reminders remain available."}</span><Action variant="outline" onClick={() => { void retryDeadlines().catch(() => {}); }}><RefreshCw size={14} /> Retry deadlines</Action></div>}
    {pendingProposalsError && <div className="fresh-message is-error" role="alert"><span>Official deadline proposals could not be loaded.</span><Action variant="outline" onClick={() => { void retryPendingProposals().catch(() => {}); }}><RefreshCw size={14} /> Retry proposals</Action></div>}
    {mode && <Surface className="fresh-form-surface"><div className="fresh-section-title"><div><Eyebrow>NEW COMMITMENT</Eyebrow><h2>{mode === "personal" ? "Add a private reminder" : mode === "class" ? "Publish a class deadline" : "Propose an official deadline"}</h2><p>{mode === "personal" ? "Visible only within the scope supported by your account." : mode === "class" ? "This is shared to the selected cohort." : "The proposal is sent to faculty for approval before it becomes official."}</p></div><Action variant="icon" onClick={() => setMode("")} title="Close form"><X size={16} /></Action></div><form className="fresh-form-grid" onSubmit={async (e) => { const fn = mode === "personal" ? addDeadline : mode === "class" ? createClassDeadline : proposeOfficialDeadline; if (await fn(e)) setMode(""); }}><Field label="Title"><input name="title" maxLength="200" required placeholder="e.g. Discrete mathematics assignment" /></Field><Field label="Type"><select name="type"><option value="assignment">Assignment</option><option value="exam">Exam</option><option value="personal">Personal</option><option value="quiz">Quiz</option></select></Field><Field label="Due date"><input name="due_date" type="date" required defaultValue={localDateKey()} /></Field><Field label="Subject (optional)"><select name="subject_id" defaultValue=""><option value="">No subject</option>{subjects.map((s) => <option key={s.id} value={s.id}>{s.code} · {s.name}</option>)}</select></Field>{mode !== "personal" && <Field label="Cohort"><select name="cohort_id" required defaultValue={String(cohorts[0]?.cohort_id || "")}><option value="">Select cohort</option>{cohorts.map((c) => <option key={c.cohort_id} value={c.cohort_id}>{c.college_name || "College"} · {c.branch || "Class"} · {c.admission_year || "—"}</option>)}</select></Field>}<Field label="Notes"><textarea name="notes" rows="2" maxLength="4000" placeholder="Optional instructions" /></Field><div className="fresh-form-actions"><Action type="submit"><Check size={15} /> {mode === "proposal" ? "Send proposal" : mode === "class" ? "Publish deadline" : "Save reminder"}</Action><Action variant="quiet" onClick={() => setMode("")}>Cancel</Action></div></form></Surface>}
    {editingDeadline && !mode && <Surface className="fresh-form-surface fresh-deadline-edit-surface"><div className="fresh-section-title"><div><Eyebrow>EDIT PERSONAL REMINDER</Eyebrow><h2>Update this commitment</h2><p>Only your personal reminders can be edited here. Shared and official class deadlines remain controlled by their authorized owners.</p></div><Action variant="icon" onClick={() => setEditingDeadline(null)} title="Close editor"><X size={16} /></Action></div><form className="fresh-form-grid" onSubmit={saveEditedDeadline}><Field label="Title"><input name="title" maxLength="200" required defaultValue={editingDeadline.title || ""} /></Field><Field label="Type"><select name="type" defaultValue={editingDeadline.type || "assignment"}><option value="assignment">Assignment</option><option value="exam">Exam</option><option value="personal">Personal</option><option value="quiz">Quiz</option></select></Field><Field label="Due date"><input name="due_date" type="date" required defaultValue={String(editingDeadline.due_date || "").slice(0, 10)} /></Field><Field label="Subject (optional)"><select name="subject_id" defaultValue={editingDeadline.subject_id == null ? "" : String(editingDeadline.subject_id)}><option value="">No subject</option>{subjects.map((subject) => <option key={subject.id} value={subject.id}>{subject.code} · {subject.name}</option>)}</select></Field><Field label="Notes"><textarea name="notes" rows="3" maxLength="4000" defaultValue={editingDeadline.notes || ""} /></Field><div className="fresh-form-actions"><Action type="submit"><Check size={15} /> Save changes</Action><Action variant="quiet" onClick={() => setEditingDeadline(null)}>Cancel</Action></div></form></Surface>}
    {Boolean(context?.is_platform_admin || faculty.length) && !pendingProposalsLoading && !pendingProposalsError && pendingProposals.length > 0 && <Surface className="fresh-review-queue"><div className="fresh-section-title"><div><Eyebrow>REVIEW QUEUE</Eyebrow><h2>Official deadline proposals</h2></div><Tag tone="clay">{pendingProposals.length} pending</Tag></div>{pendingProposals.map((item) => <div className="fresh-proposal-row" key={item.id}><div><b>{item.title}</b><span>{item.type} · {dateLabel(item.due_date)} · cohort {item.cohort_id}</span>{item.notes && <p>{item.notes}</p>}</div><div className="fresh-button-group"><Action variant="sage" onClick={() => decideDeadlineProposal(item, "approved")}><Check size={14} /> Approve</Action><Action variant="quiet" onClick={() => decideDeadlineProposal(item, "rejected")}>Decline</Action></div></div>)}</Surface>}
    <div className="fresh-deadline-layout"><Surface className="fresh-deadline-list-board"><div className="fresh-section-title"><div><Eyebrow>THE QUEUE</Eyebrow><h2>All commitments</h2><p>Sort and filter by what needs doing.</p></div><Tag>{deadlinesLoading || deadlinesError ? "— items" : `${visible.length} items`}</Tag></div><label className="fresh-search"><Search size={16} /><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search title or subject" aria-label="Search commitments" /></label><div className="fresh-mode-switch fresh-filter-switch">{[["open", `Open ${deadlinesError || deadlinesLoading ? "—" : open.length}`], ["overdue", `Overdue ${deadlinesError || deadlinesLoading ? "—" : overdue.length}`], ["done", `Completed ${deadlinesError || deadlinesLoading ? "—" : deadlines.length - open.length}`]].map(([id, label]) => <button key={id} onClick={() => setFilter(id)} className={filter === id ? "active" : ""} aria-pressed={filter === id}>{label}</button>)}</div>{deadlinesLoading ? <div className="fresh-loading-panel" role="status" aria-live="polite"><div className="fresh-loading-lines" aria-hidden="true"><span /><span /><span /></div><p>Loading commitments…</p></div> : deadlinesError ? <BlankSlate icon={CircleAlert} title="Commitments unavailable" body="The request failed, so AcadBud cannot confirm whether your list is empty." action={<Action variant="outline" onClick={() => { void retryDeadlines().catch(() => {}); }}>Retry commitments <RefreshCw size={14} /></Action>} /> : visible.length ? visible.map((item) => <DeadlineLine key={item.id} item={item} subjects={subjects} onToggle={toggleDeadline} canEdit={item.source === "user" && item.owner_id != null} onEdit={(deadline) => { setMode(""); setEditingDeadline(deadline); }} onDelete={deletePersonalDeadline} />) : <BlankSlate icon={CalendarClock} title="No commitments in this view" body={query ? "Change your search or clear the filters." : "Create a reminder or switch to completed items."} action={<Action variant="outline" onClick={() => { setQuery(""); setFilter("open"); }}>Reset view</Action>} />}</Surface>
      <Surface className="fresh-calendar-board"><div className="fresh-section-title"><div><Eyebrow>CALENDAR</Eyebrow><h2>{month.toLocaleDateString("en-IN", { month: "long", year: "numeric" })}</h2></div><div className="fresh-button-group"><Action variant="icon" title="Previous month" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}><ChevronLeft size={15} /></Action><Action variant="icon" title="Next month" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}><ChevronRight size={15} /></Action></div></div>{deadlinesLoading ? <div className="fresh-loading-panel" role="status" aria-live="polite"><div className="fresh-loading-lines" aria-hidden="true"><span /><span /><span /></div><p>Loading calendar…</p></div> : deadlinesError ? <BlankSlate icon={CircleAlert} title="Calendar unavailable" body="Commitments could not be loaded, so dates are not being shown as empty." action={<Action variant="outline" onClick={() => { void retryDeadlines().catch(() => {}); }}>Retry calendar <RefreshCw size={14} /></Action>} /> : <><div className="fresh-calendar-grid">{["M", "T", "W", "T", "F", "S", "S"].map((d, i) => <span key={`${d}-${i}`}>{d}</span>)}{cal.map((date) => { const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`; const entries = deadlines.filter((item) => item.due_date === key); const sameMonth = date.getMonth() === month.getMonth(); return <button key={key} className={`${sameMonth ? "" : "outside"}${day === key ? " selected" : ""}${key === localDateKey() ? " today" : ""}${entries.length ? " has-items" : ""}`} onClick={() => setDay(key)} aria-pressed={day === key} aria-label={`${dateLabel(key, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}${entries.length ? `, ${entries.length} commitments` : ""}`}><span>{date.getDate()}</span>{entries.length > 0 && <i />}</button>; })}</div><div className="fresh-calendar-agenda"><div><b>{day ? dateLabel(day, { weekday: "long", day: "numeric", month: "long" }) : "Choose a day"}</b><small>{day ? deadlines.filter((item) => item.due_date === day).length : "Select a date to inspect commitments"}</small></div>{day && deadlines.filter((item) => item.due_date === day).map((item) => <div key={item.id}><span>{item.title}</span><Tag tone={dueMeta(item).tone}>{dueMeta(item).label}</Tag></div>)}</div></>}</Surface></div>
  </div>;
}

function FreshPlanner({ w }) {
  const { studyPlan = [], studyPlanLoading, studyPlanError, studyPlanStale, retryPlan, topicRows = [], addStudyItem, generatePlan, deleteStudyItem, runAction, workspaceApi, loadPlan } = w;
  const [showForm, setShowForm] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [mode, setMode] = useState("upcoming");
  const todayKey = localDateKey();
  const open = studyPlan.filter((i) => i.status === "planned").sort((a, b) => String(a.scheduled_for).localeCompare(String(b.scheduled_for)));
  const completed = studyPlan.filter((i) => i.status === "completed");
  const skipped = studyPlan.filter((i) => i.status === "skipped");
  const todayCount = open.filter((i) => i.scheduled_for === todayKey).length;
  const overdue = open.filter((i) => i.scheduled_for < todayKey).length;
  const groups = open.reduce((map, item) => { const key = item.scheduled_for || "Unscheduled"; map.set(key, [...(map.get(key) || []), item]); return map; }, new Map());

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

  return <div className="fresh-workspace" data-workspace="study-calendar"><PageHeader page="planner" title="Study calendar" description="A session exists because you created it or generated a plan—not because a deadline exists." actions={<div className="fresh-button-group"><Action variant="outline" onClick={generatePlan}><Sparkles size={15} /> Generate 7-day plan</Action><Action onClick={openNewSession}><Plus size={15} /> Add session</Action></div>} />
    <StaleDataNotices items={[{ stale: studyPlanStale, label: "study sessions", retry: retryPlan }]} />
    <div className="fresh-metric-grid four"><Metric label="Planned sessions" value={studyPlanLoading ? "…" : studyPlanError ? "—" : open.length} note={studyPlanError ? "Could not load sessions" : "Still on the calendar"} icon={CalendarDays} /><Metric label="Scheduled today" value={studyPlanLoading ? "…" : studyPlanError ? "—" : todayCount} note="Your current day" icon={Clock3} tone="tertiary" /><Metric label="Overdue sessions" value={studyPlanLoading ? "…" : studyPlanError ? "—" : overdue} note="Review and reschedule manually" icon={CircleAlert} tone="clay" /><Metric label="Completed" value={studyPlanLoading ? "…" : studyPlanError ? "—" : completed.length} note="Explicitly marked complete" icon={CheckCircle2} tone="quaternary" /></div>
    {showForm && <Surface className="fresh-form-surface"><div className="fresh-section-title"><div><Eyebrow>{editingItem ? "EDIT PLANNED SESSION" : "PLAN A SESSION"}</Eyebrow><h2>{editingItem ? "Update this study block" : "Add a study block"}</h2><p>{editingItem ? "Change its title, date, focus or priority. Completion status stays unchanged." : "Pick a date and focus. This will not change your deadlines."}</p></div><Action variant="icon" onClick={() => { setShowForm(false); setEditingItem(null); }} title="Close form"><X size={16} /></Action></div><form key={editingItem ? `edit-${editingItem.id}` : "new-session"} className="fresh-form-grid" onSubmit={submitSession}><Field label="Session title"><input name="title" required maxLength="180" placeholder="Revise eigenvalues" defaultValue={editingItem?.title || ""} /></Field><Field label="Date"><input name="scheduled_for" type="date" required defaultValue={editingItem?.scheduled_for || todayKey} /></Field><Field label="Priority"><select name="priority" defaultValue={String(editingItem?.priority ?? 2)}><option value="1">High</option><option value="2">Medium</option><option value="3">Low</option></select></Field><Field label="Topic (optional)"><select name="topic_id" defaultValue={editingItem?.topic_id == null ? "" : String(editingItem.topic_id)}><option value="">General study</option>{topicRows.map((topic) => <option value={topic.id} key={topic.id}>{topic.name}</option>)}</select></Field><Field label="Notes"><textarea name="notes" rows="2" maxLength="5000" defaultValue={editingItem?.notes || ""} /></Field><div className="fresh-form-actions"><Action type="submit">{editingItem ? <><Check size={15} /> Save changes</> : <><Plus size={15} /> Add session</>}</Action><Action variant="quiet" onClick={() => { setShowForm(false); setEditingItem(null); }}>Cancel</Action></div></form></Surface>}
    <Surface className="fresh-schedule-board"><div className="fresh-section-title"><div><Eyebrow>WEEKLY AGENDA</Eyebrow><h2>Your next sessions</h2><p>Grouped by scheduled date in ascending order.</p></div><div className="fresh-mode-switch"><button className={mode === "upcoming" ? "active" : ""} onClick={() => setMode("upcoming")} aria-pressed={mode === "upcoming"}>Upcoming {studyPlanLoading || studyPlanError ? "—" : open.length}</button><button className={mode === "history" ? "active" : ""} onClick={() => setMode("history")} aria-pressed={mode === "history"}>History {studyPlanLoading || studyPlanError ? "—" : completed.length + skipped.length}</button></div></div>{studyPlanLoading && !studyPlan.length ? <div className="fresh-loading-panel" role="status" aria-live="polite"><div className="fresh-loading-lines" aria-hidden="true"><span /><span /><span /></div><p>Loading your study sessions…</p></div> : studyPlanError && !studyPlan.length ? <BlankSlate icon={CircleAlert} title="Study plan unavailable" body="The request failed, so AcadBud cannot confirm whether your planner is empty." action={<Action variant="outline" onClick={() => { void retryPlan().catch(() => {}); }}>Retry planner <RefreshCw size={14} /></Action>} /> : mode === "upcoming" ? open.length ? [...groups.entries()].map(([date, items]) => <section className="fresh-agenda-day" key={date}><div className="fresh-agenda-date"><strong>{date === todayKey ? "Today" : dateLabel(date, { weekday: "short", day: "numeric" })}</strong><span>{items.length} session{items.length === 1 ? "" : "s"}</span></div><div className="fresh-agenda-items">{items.map((item) => <div className="fresh-study-task" key={item.id}><button className="fresh-round-check" onClick={() => runAction(async () => { await workspaceApi.studyPlan.update(item.id, { status: "completed" }); await loadPlan(); }, "Session marked complete.")} aria-label={`Mark ${item.title} complete`}><Check size={14} /></button><div className="fresh-study-task-copy"><b>{item.title}</b><span>{item.notes || topicRows.find((topic) => String(topic.id) === String(item.topic_id))?.name || "General study"}</span></div><Tag tone={item.priority === 1 ? "clay" : item.priority === 2 ? "sage" : "default"}>{item.priority === 1 ? "High" : item.priority === 2 ? "Medium" : "Low"}</Tag><div className="fresh-study-actions"><Action variant="icon" title={`Edit ${item.title}`} ariaLabel={`Edit ${item.title}`} onClick={() => openEditSession(item)}><Pencil size={14} /></Action><Action variant="icon" title={`Delete ${item.title}`} ariaLabel={`Delete ${item.title}`} onClick={() => deleteStudyItem(item)}><Trash2 size={14} /></Action></div></div>)}</div></section>) : <BlankSlate icon={CalendarDays} title="No sessions planned" body="Add a block or generate a seven-day plan from your syllabus." action={<Action onClick={generatePlan}><Sparkles size={15} /> Generate a plan</Action>} /> : [...completed, ...skipped].length ? [...completed, ...skipped].map((item) => <div className="fresh-study-task history" key={item.id}><span className="fresh-history-mark">{item.status === "completed" ? <CheckCircle2 size={17} /> : <ArrowDownRight size={17} />}</span><div className="fresh-study-task-copy"><b>{item.title}</b><span>{dateLabel(item.scheduled_for)} · {item.status}</span></div><Action variant="quiet" onClick={() => runAction(async () => { await workspaceApi.studyPlan.update(item.id, { status: "planned" }); await loadPlan(); }, "Session reopened.")}>Reopen</Action><Action variant="icon" title="Delete session" onClick={() => deleteStudyItem(item)}><Trash2 size={14} /></Action></div>) : <BlankSlate icon={CheckCircle2} title="History is empty" body="Completed or skipped sessions will be listed here." />}</Surface>
  </div>;
}

function FreshAnnouncements({ w }) {
  const { announcements = [], announcementsLoading, announcementsError, announcementsStale, retryAnnouncements, notifications = [], notificationsLoading, notificationsError, notificationsStale, retryNotifications, context, publishAnnouncement, markRead, runAction, workspaceApi, loadNotifications } = w;
  const [search, setSearch] = useState(""); const [scope, setScope] = useState("all"); const [noteFilter, setNoteFilter] = useState("unread"); const [compose, setCompose] = useState(false);
  const [olderNotifications, setOlderNotifications] = useState([]); const [olderNotificationsLoading, setOlderNotificationsLoading] = useState(false); const [olderNotificationsError, setOlderNotificationsError] = useState(""); const [hasMoreNotifications, setHasMoreNotifications] = useState(false); const [paginationInitialized, setPaginationInitialized] = useState(false); const [notificationOffset, setNotificationOffset] = useState(null);
  useEffect(() => { if (!paginationInitialized && !notificationsLoading && !notificationsError) { setNotificationOffset(notifications.length); setHasMoreNotifications(notifications.length >= NOTIFICATION_PAGE_SIZE); setPaginationInitialized(true); } }, [paginationInitialized, notificationsLoading, notificationsError, notifications.length]);
  const allNotifications = [...new Map([...notifications, ...olderNotifications].map((item) => [String(item.id), item])).values()];
  const unread = allNotifications.filter((n) => !n.read_at); const targets = [...new Map([...(context?.classes || []).filter((c) => c.role === "cr"), ...(context?.faculty_assignments || []).map((a) => ({ ...a, cohort_id: a.cohort_id }))].map((item) => [String(item.cohort_id), item])).values()];
  const visible = announcements.filter((item) => (scope === "all" || item.audience_scope === scope) && `${item.title} ${item.body}`.toLowerCase().includes(search.trim().toLowerCase())); const visibleNotes = noteFilter === "unread" ? unread : allNotifications;
  async function loadOlderNotifications() {
    if (olderNotificationsLoading || !hasMoreNotifications) return;
    setOlderNotificationsLoading(true); setOlderNotificationsError("");
    try {
      const offset = notificationOffset ?? notifications.length;
      const page = await workspaceApi.notifications.list({ limit: NOTIFICATION_PAGE_SIZE, offset });
      const rows = Array.isArray(page) ? page : [];
      const known = new Set([...notifications, ...olderNotifications].map((item) => String(item.id)));
      setOlderNotifications((current) => [...current, ...rows.filter((item) => !known.has(String(item.id)))]);
      setNotificationOffset(offset + rows.length);
      setHasMoreNotifications(rows.length >= NOTIFICATION_PAGE_SIZE);
    } catch (error) {
      setOlderNotificationsError(error?.message || "Older notifications could not be loaded.");
    } finally { setOlderNotificationsLoading(false); }
  }
  async function markNotificationRead(item) {
    const saved = await markRead(item);
    if (saved && olderNotifications.some((entry) => String(entry.id) === String(item.id))) {
      const readAt = new Date().toISOString();
      setOlderNotifications((current) => current.map((entry) => String(entry.id) === String(item.id) ? { ...entry, read_at: entry.read_at || readAt } : entry));
    }
  }
  async function markAllNotificationsRead() {
    const saved = await runAction(async () => { await workspaceApi.notifications.markAllRead(); await loadNotifications(); }, "All notifications marked as read.");
    if (saved) {
      const readAt = new Date().toISOString();
      setOlderNotifications((current) => current.map((item) => ({ ...item, read_at: item.read_at || readAt })));
    }
  }
  return <div className="fresh-workspace" data-workspace="campus-wire"><PageHeader page="announcements" title="Campus wire" description="Published class announcements and private notifications remain separate streams." actions={<div className="fresh-button-group">{targets.length > 0 && <Action onClick={() => setCompose(!compose)}><Plus size={15} /> Compose update</Action>}<Action variant="outline" onClick={markAllNotificationsRead} disabled={notificationsLoading || notificationsError || (!unread.length && !hasMoreNotifications)}>Mark all read</Action></div>} />
    <StaleDataNotices items={[
      { stale: announcementsStale, label: "announcements", retry: retryAnnouncements },
      { stale: notificationsStale, label: "private notifications", retry: retryNotifications },
    ]} />
    {compose && <Surface className="fresh-form-surface"><div className="fresh-section-title"><div><Eyebrow>PUBLISH TO A COHORT</Eyebrow><h2>New class update</h2><p>Publishing creates in-app notifications for the selected cohort.</p></div><Action variant="icon" onClick={() => setCompose(false)}><X size={16} /></Action></div><form className="fresh-form-grid" onSubmit={async (e) => { if (await publishAnnouncement(e)) setCompose(false); }}><Field label="Class"><select name="cohort_id" defaultValue={targets[0]?.cohort_id || ""} required>{targets.map((item) => <option key={item.cohort_id} value={item.cohort_id}>{item.college_name || "College"} · {item.branch || "Cohort"} · {item.admission_year || "—"}</option>)}</select></Field><Field label="Headline"><input name="title" maxLength="180" required placeholder="Lab submission update" /></Field><Field label="Message"><textarea name="body" rows="4" maxLength="20000" required placeholder="Write the details for your class…" /></Field><div className="fresh-form-actions"><Action type="submit"><MessageSquareText size={15} /> Publish update</Action><Action variant="quiet" onClick={() => setCompose(false)}>Cancel</Action></div></form></Surface>}
    <div className="fresh-wire-layout"><main className="fresh-wire-feed"><Surface><div className="fresh-section-title"><div><Eyebrow>01 / ANNOUNCEMENTS</Eyebrow><h2>Class and college updates</h2><p>Latest first; audience scope is shown explicitly.</p></div><Tag>{announcementsLoading || announcementsError ? "— updates" : `${announcements.length} updates`}</Tag></div><label className="fresh-search"><Search size={16} /><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search updates" aria-label="Search announcements" /></label><div className="fresh-mode-switch fresh-filter-switch">{[["all", "All scope"], ["cohort", "My class"], ["college", "College-wide"]].map(([id, label]) => <button key={id} className={scope === id ? "active" : ""} onClick={() => setScope(id)} aria-pressed={scope === id}>{label}</button>)}</div>{announcementsLoading ? <div className="fresh-loading-panel" role="status" aria-live="polite"><div className="fresh-loading-lines" aria-hidden="true"><span /><span /><span /></div><p>Loading authorized announcements…</p></div> : announcementsError ? <BlankSlate icon={CircleAlert} title="Announcements unavailable" body="The request failed, so this feed cannot be treated as empty." action={<Action variant="outline" onClick={() => { void retryAnnouncements().catch(() => {}); }}>Retry announcements <RefreshCw size={14} /></Action>} /> : visible.length ? visible.map((item, index) => <article className="fresh-wire-story" key={item.id}><div className="fresh-story-date"><span>{dateLabel(item.published_at || item.created_at, { month: "short", day: "2-digit" }).split(" ")[0]}</span><b>{dateLabel(item.published_at || item.created_at, { day: "2-digit" })}</b></div><div><div className="fresh-story-kicker"><Tag tone={item.audience_scope === "college" ? "oak" : "sage"}>{item.audience_scope === "college" ? "College-wide" : "Class update"}</Tag><span>ISSUE {String(index + 1).padStart(2, "0")}</span></div><h3>{item.title}</h3><p>{item.body}</p><small>{formatDateTime(item.published_at || item.created_at)}</small></div></article>) : <BlankSlate icon={MessageSquareText} title={announcements.length ? "No matching updates" : "Nothing published yet"} body="When an authorized class representative or faculty member posts an update, it appears here." action={search || scope !== "all" ? <Action variant="quiet" onClick={() => { setSearch(""); setScope("all"); }}>Clear filters</Action> : null} />}</Surface></main>
      <aside className="fresh-notification-rail"><Surface><div className="fresh-section-title"><div><Eyebrow>02 / YOUR INBOX</Eyebrow><h2>Notifications</h2><p>Private to your account.</p></div><span className="fresh-unread-counter" title="Unread among notifications loaded in this view">{notificationsLoading || notificationsError ? "—" : unread.length}</span></div><div className="fresh-mode-switch fresh-filter-switch"><button className={noteFilter === "unread" ? "active" : ""} onClick={() => setNoteFilter("unread")}>Unread</button><button className={noteFilter === "all" ? "active" : ""} onClick={() => setNoteFilter("all")}>All</button></div>{notificationsLoading ? <div className="fresh-loading-panel" role="status" aria-live="polite"><div className="fresh-loading-lines" aria-hidden="true"><span /><span /></div><p>Loading your inbox…</p></div> : notificationsError ? <BlankSlate icon={CircleAlert} title="Inbox unavailable" body="Notifications could not be loaded, so the inbox state is unknown." action={<Action variant="outline" onClick={() => { void retryNotifications().catch(() => {}); }}>Retry inbox <RefreshCw size={14} /></Action>} /> : visibleNotes.length ? visibleNotes.map((item) => <article className={`fresh-notification-item${item.read_at ? " read" : ""}`} key={item.id}><span className="fresh-notification-marker" /><div><b>{item.title}</b>{item.body && <p>{item.body}</p>}<small>{formatDateTime(item.created_at)}</small>{!item.read_at && <button onClick={() => markNotificationRead(item)}>Mark read <Check size={13} /></button>}</div></article>) : <BlankSlate icon={CheckCircle2} title={noteFilter === "unread" ? "You're all caught up" : "Inbox is empty"} body="New personal notifications appear here." />}{!notificationsLoading && !notificationsError && allNotifications.length > 0 && <div className="fresh-notification-pagination"><small>Showing {allNotifications.length} loaded notification{allNotifications.length === 1 ? "" : "s"}</small>{olderNotificationsError && <p className="fresh-inline-error" role="alert">{olderNotificationsError}</p>}{hasMoreNotifications ? <Action variant="outline" onClick={loadOlderNotifications} disabled={olderNotificationsLoading}>{olderNotificationsLoading ? <><RefreshCw size={14} /> Loading older notifications…</> : <>Load older notifications <ArrowDownRight size={14} /></>}</Action> : <small className="fresh-muted-note">You’ve reached the oldest available notification.</small>}</div>}</Surface></aside></div>
  </div>;
}

function FreshAI({ w }) {
  const taskOptions = [
    { id: "explain", title: "Explain a concept", body: "Break down difficult material step by step." },
    { id: "summarize", title: "Summarize notes", body: "Create a concise, structured study summary." },
    { id: "make_quiz", title: "Make a revision quiz", body: "Create practice questions from the material you provide." },
  ];
  const {
    aiTask, setAiTask, aiContent, setAiContent, aiContext, setAiContext,
    aiResult, aiResultContext, askAI, setPage, busy,
  } = w;
  const resultTask = aiResult?.task || aiTask;
  const resultText = resultTask === "make_quiz" ? studyQuizQuestionsForCopy(aiResult?.result) : studyResultToText(aiResult?.result);
  const requestLength = getStudyRequestLength(aiContext, aiContent);
  const requestTooLong = requestLength > STUDY_REQUEST_MAX_LENGTH;
  const returnToSource = (source) => {
    if (source?.returnTo?.page) setPage(source.returnTo.page, source.returnTo.query || {});
  };
  const removeContext = () => {
    if (aiContext?.initialInstruction && aiContent.trim() === aiContext.initialInstruction.trim()) setAiContent("");
    setAiContext(null);
  };
  return <div className="fresh-workspace" data-workspace="study-companion">
    <PageHeader page="ai" title="Study companion" description="Use syllabus or question context when it helps. Review exactly what will be sent, then check the output against your course resources." />
    <div className="fresh-ai-layout">
      <aside className="fresh-ai-rail">
        <div className="fresh-ai-intro-mark"><Sparkles size={22} /></div>
        <Eyebrow>ACADEMIC WORKBENCH</Eyebrow>
        <h2>Study with a purpose.</h2>
        <p>Pick a task, add or attach material you're comfortable sending to the AI provider, and generate a response.</p>
        <div className="fresh-ai-safety"><CircleAlert size={15} /><span>Your request and any attached context are sent to Gemini for processing. Do not include sensitive personal information.</span></div>
        <div className="fresh-ai-steps"><div><span>01</span><b>Choose an output</b></div><div><span>02</span><b>Review source context</b></div><div><span>03</span><b>Review and verify</b></div></div>
      </aside>
      <main className="fresh-ai-main">
        {aiContext ? <Surface className="fresh-ai-context-card" aria-labelledby="fresh-ai-context-title">
          <div className="fresh-ai-context-head">
            <div><Eyebrow>ATTACHED CONTEXT / {aiContext.sourcePage || "ACADBUD"}</Eyebrow><h2 id="fresh-ai-context-title">{aiContext.title || "Study context"}</h2><p>{aiContext.subtitle || "Context from another AcadBud workspace."}</p></div>
            <Tag tone="sage">{aiContext.kind === "topic" ? "Syllabus topic" : "Question"}</Tag>
          </div>
          <div className="fresh-ai-context-actions">
            {aiContext.returnTo?.page && <Action variant="outline" onClick={() => returnToSource(aiContext)}><ArrowLeft size={14} /> Return to source</Action>}
            <Action variant="quiet" onClick={removeContext}><X size={14} /> Remove context</Action>
          </div>
          <details className="fresh-ai-context-source">
            <summary>Review source text sent with the request</summary>
            <pre>{aiContext.material}</pre>
          </details>
          <p className="fresh-ai-context-disclosure">This source is included when you generate a response. Answer keys and solution text are intentionally excluded from question context.</p>
        </Surface> : <div className="fresh-ai-no-context"><Sparkles size={16} /><span>No app context attached. You can paste your own notes or material below.</span></div>}
        <Surface className="fresh-ai-composer">
          <div className="fresh-section-title"><div><Eyebrow>NEW STUDY REQUEST</Eyebrow><h2>What are you working on?</h2></div><span className={`fresh-character-count${requestTooLong ? " is-over-limit" : ""}`}>{requestLength.toLocaleString()}/{STUDY_REQUEST_MAX_LENGTH.toLocaleString()}</span></div>
          <div className="fresh-ai-task-grid">{taskOptions.map((option) => <button key={option.id} className={aiTask === option.id ? "active" : ""} onClick={() => setAiTask(option.id)} aria-pressed={aiTask === option.id}><span>{option.id === "explain" ? <Layers3 size={18} /> : option.id === "summarize" ? <FileText size={18} /> : <Target size={18} />}</span><b>{option.title}</b><small>{option.body}</small></button>)}</div>
          <form onSubmit={askAI}>
            <Field label={aiContext ? "What would you like to do with this context?" : "Your study material or request"}>
              <textarea value={aiContent} maxLength={12000} rows={8} onChange={(e) => setAiContent(e.target.value)} required placeholder={aiContext ? "Ask for an explanation, revision outline, examples, or a practice approach…" : "Paste a concept, notes, or a section of course material…"} />
            </Field>
            {requestTooLong && <p className="fresh-ai-context-limit" role="alert">Attached context plus your request exceeds the 12,000-character API limit. Shorten your instruction or remove the context before generating.</p>}
            <div className="fresh-ai-form-footer"><small>{aiContext ? "The source text above and your instruction below are sent together." : "Responses can be incomplete or incorrect. Verify important academic details."}</small><Action type="submit" disabled={!aiContent.trim() || requestTooLong || Boolean(busy)}><Sparkles size={16} /> {busy ? "Generating…" : "Generate study help"} <ArrowRight size={15} /></Action></div>
          </form>
        </Surface>
        {aiResult ? <Surface className="fresh-ai-result">
          <div className="fresh-section-title"><div><Eyebrow>RESPONSE / {aiResult.model || "AI PROVIDER"}</Eyebrow><h2>Your study output</h2><p>{aiResult.cached ? "Cached response" : "New response"} · Check against your source material.</p></div><Action variant="outline" onClick={() => navigator.clipboard?.writeText(resultText)}><Copy size={15} /> {resultTask === "make_quiz" ? "Copy questions" : "Copy text"}</Action></div>
          {aiResultContext && <div className="fresh-ai-result-context"><span>Generated with {aiResultContext.sourcePage} context</span><strong>{aiResultContext.title}</strong>{aiResultContext.subtitle && <small>{aiResultContext.subtitle}</small>}{aiResultContext.returnTo?.page && <Action variant="quiet" onClick={() => returnToSource(aiResultContext)}><ArrowLeft size={14} /> Return to source</Action>}</div>}
          <StudyResponse task={resultTask} result={aiResult.result} />
        </Surface> : <div className="fresh-ai-empty"><Sparkles size={18} /><div><b>Your result appears here</b><span>The response stays in this workspace after generation.</span></div></div>}
      </main>
    </div>
  </div>;
}

function FreshBookmarks({ w }) {
  const { bookmarks = [], bookmarksLoading, bookmarksError, bookmarksStale, retryBookmarks, onRemoveBookmark, setPage, workspaceApi } = { ...w, onRemoveBookmark: w.removeBookmark };
  const [revisionDashboard, setRevisionDashboard] = useState(null);
  const [revisionLoading, setRevisionLoading] = useState(true);
  const [revisionError, setRevisionError] = useState("");
  const [revisionBusy, setRevisionBusy] = useState({});
  const [revisionNotice, setRevisionNotice] = useState("");
  const [query, setQuery] = useState("");
  const loadRevisionDashboard = useCallback(async () => {
    setRevisionLoading(true);
    setRevisionError("");
    try {
      const payload = await workspaceApi.revision.dashboard({ limit: 40 });
      setRevisionDashboard(payload);
      return payload;
    } catch (error) {
      setRevisionError(error?.message || "Smart revision could not be loaded.");
      throw error;
    } finally {
      setRevisionLoading(false);
    }
  }, [workspaceApi]);
  useEffect(() => { void loadRevisionDashboard().catch(() => {}); }, [loadRevisionDashboard]);
  async function rateRevision(item, rating) {
    const key = String(item.question_id);
    if (revisionBusy[key]) return;
    setRevisionBusy((state) => ({ ...state, [key]: true }));
    setRevisionNotice("");
    try {
      await workspaceApi.revision.review(item.question_id, rating);
      await loadRevisionDashboard();
      setRevisionNotice(rating === "again" ? "This question is scheduled for another look tomorrow." : "Revision interval updated.");
    } catch (error) {
      setRevisionNotice(error?.message || "Your revision schedule could not be updated.");
    } finally {
      setRevisionBusy((state) => ({ ...state, [key]: false }));
    }
  }
  const [subject, setSubject] = useState("all");
  const [sort, setSort] = useState("recent");
  const [attemptFilter, setAttemptFilter] = useState("all");
  const [removingBookmarks, setRemovingBookmarks] = useState({});
  const subjects = [...new Set(bookmarks.map((item) => item.subject_name).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  async function removeSavedQuestion(item) {
    const key = String(item.id);
    if (removingBookmarks[key]) return;
    setRemovingBookmarks((state) => ({ ...state, [key]: true }));
    try { await onRemoveBookmark?.(item); }
    finally { setRemovingBookmarks((state) => ({ ...state, [key]: false })); }
  }
  const hasActiveRevisionFilters = Boolean(query.trim()) || subject !== "all" || sort !== "recent" || attemptFilter !== "all";
  const visible = bookmarks
    .filter((item) => {
      const lastOutcome = String(item.last_attempt_outcome || "");
      const needsReview = ["incorrect", "needs_review", "unverified"].includes(lastOutcome);
      const attemptMatch = attemptFilter === "all"
        || (attemptFilter === "never" && !(Number(item.attempt_count) > 0))
        || (attemptFilter === "review" && needsReview)
        || (attemptFilter === "correct" && lastOutcome === "correct");
      return attemptMatch && (subject === "all" || item.subject_name === subject)
        && (!query.trim() || `${item.question_text || ""} ${item.topic_name || ""} ${item.subject_name || ""} ${item.exam_year || ""} ${item.exam_type || ""} ${item.question_no || ""} ${item.paper_code || ""}`.toLowerCase().includes(query.trim().toLowerCase()));
    })
    .sort((a, b) => sort === "recent"
      ? String(b.created_at || b.id).localeCompare(String(a.created_at || a.id))
      : sort === "subject"
        ? String(a.subject_name || "").localeCompare(String(b.subject_name || ""))
        : String(a.topic_name || "").localeCompare(String(b.topic_name || "")));

  return <div className="fresh-workspace" data-workspace="revision-queue">
    <PageHeader page="bookmarks" title="Revision queue" description="Saved questions ready to revisit. The queue is a library—not a completion or mastery score." actions={<div className="fresh-button-group"><Action onClick={() => setPage("quiz-lab", { source: "saved" })}><ListChecks size={15} /> Quiz saved questions</Action><div className="fresh-bookmark-count"><Bookmark size={17} /><strong>{bookmarksLoading || bookmarksError ? "—" : bookmarks.length}</strong><span>saved</span></div></div>} />
    <StaleDataNotices items={[{ stale: bookmarksStale, label: "revision queue", retry: retryBookmarks }]} />
    <Surface className="fresh-revision-engine">
      <div className="fresh-revision-engine-head">
        <div><Eyebrow>SPACED REVISION</Eyebrow><h2>What deserves another look?</h2><p>Intervals adapt to your submitted practice and Quiz Lab attempts. Unverified and written responses are not treated as wrong answers.</p></div>
        <Action variant="outline" onClick={() => { void loadRevisionDashboard().catch(() => {}); }} disabled={revisionLoading}><RefreshCw size={14} /> {revisionLoading ? "Refreshing…" : "Refresh signals"}</Action>
      </div>
      {revisionNotice && <p className="fresh-revision-feedback" role="status">{revisionNotice}</p>}
      {revisionError && !revisionDashboard && <BlankSlate icon={CircleAlert} title="Revision signals unavailable" body={revisionError} action={<Action variant="outline" onClick={() => { void loadRevisionDashboard().catch(() => {}); }}>Retry <RefreshCw size={14} /></Action>} />}
      {revisionLoading && !revisionDashboard ? <div className="fresh-loading-panel fresh-loading-panel-compact" role="status"><div className="fresh-loading-lines" aria-hidden="true"><span /><span /><span /></div><p>Building your revision queue from recent attempts…</p></div> : <>
        <div className="fresh-revision-engine-metrics">
          <div><span>Due now</span><strong>{revisionDashboard?.summary?.due_count ?? 0}</strong><small>Questions ready to revisit</small></div>
          <div><span>Coming up</span><strong>{revisionDashboard?.summary?.upcoming_count ?? 0}</strong><small>Scheduled for a later day</small></div>
          <div><span>Reviewed · 7 days</span><strong>{revisionDashboard?.summary?.reviewed_last_7_days ?? 0}</strong><small>Recorded schedule updates</small></div>
        </div>
        {revisionError && revisionDashboard && <StaleNotice label="smart revision signals" onRetry={() => loadRevisionDashboard()} />}
        {revisionDashboard?.due_items?.length > 0 ? <div className="fresh-revision-due-section"><div className="fresh-revision-subhead"><div><h3>Due for review</h3><p>Revisit the question, then rate how it felt. Your rating changes timing, not answer verification.</p></div><Tag tone="clay">{revisionDashboard.due_items.length} shown</Tag></div>
          <div className="fresh-revision-due-list">{revisionDashboard.due_items.map((item) => <article className="fresh-revision-due-item" key={item.question_id}>
            <div className="fresh-revision-due-copy"><div className="fresh-revision-tags"><Tag tone="sage">{item.subject_name}</Tag><Tag>{item.topic_name}</Tag><Tag tone={item.last_outcome === "incorrect" ? "clay" : "default"}>{String(item.last_outcome || "review").replaceAll("_", " ")}</Tag></div><MathContent as="div" className="fresh-revision-question">{item.question_text || "Question text unavailable."}</MathContent><small>{item.unit_title || "Syllabus topic"}{item.exam_year ? ` · ${item.exam_year}` : ""}{item.question_no ? ` · Q${item.question_no}` : ""}</small></div>
            <div className="fresh-revision-rating-actions"><Action variant="quiet" onClick={() => setPage("papers", { subject_id: item.subject_id, topic_id: item.topic_id })}><BookOpen size={14} /> Revisit topic</Action><div><button type="button" onClick={() => { void rateRevision(item, "again"); }} disabled={Boolean(revisionBusy[String(item.question_id)])}>Again</button><button type="button" onClick={() => { void rateRevision(item, "hard"); }} disabled={Boolean(revisionBusy[String(item.question_id)])}>Hard</button><button type="button" onClick={() => { void rateRevision(item, "good"); }} disabled={Boolean(revisionBusy[String(item.question_id)])}>Good</button><button type="button" onClick={() => { void rateRevision(item, "easy"); }} disabled={Boolean(revisionBusy[String(item.question_id)])}>Easy</button></div></div>
          </article>)}</div>
        </div> : <div className="fresh-revision-engine-empty"><span><CheckCircle2 size={18} /></span><div><strong>{revisionDashboard?.topic_recommendations?.length ? "Nothing is due right now." : "Your revision schedule starts with practice."}</strong><p>{revisionDashboard?.topic_recommendations?.length ? "Keep going; scheduled questions will return when their next interval arrives." : "Submit a few answers in Question Lab or Quiz Lab to start a personal revision schedule."}</p></div><Action variant="outline" onClick={() => setPage("quiz-lab")}><ListChecks size={14} /> Start a quiz</Action></div>}
        {revisionDashboard?.topic_recommendations?.length > 0 && <div className="fresh-revision-topics"><div className="fresh-revision-subhead"><div><h3>Topic signals</h3><p>Suggestions use recent activity; accuracy requires at least three gradable answers.</p></div></div><div className="fresh-revision-topic-grid">{revisionDashboard.topic_recommendations.slice(0, 6).map((topic) => <article key={topic.topic_id} className="fresh-revision-topic-card"><div className="fresh-revision-topic-top"><Tag tone={topic.priority === "high" ? "clay" : topic.priority === "medium" ? "oak" : "sage"}>{topic.priority} priority</Tag>{topic.accuracy_percent != null && topic.sample_size_sufficient ? <strong>{topic.accuracy_percent}%</strong> : <span>Limited data</span>}</div><h4>{topic.topic_name}</h4><small>{topic.subject_name} · {topic.unit_title}</small><p>{topic.reason}</p><div className="fresh-revision-topic-footer"><span>{topic.attempts_last_30_days} recent responses</span><Action variant="quiet" onClick={() => setPage("quiz-lab", { subject_id: topic.subject_id, topic_id: topic.topic_id })}>Quiz topic <ArrowRight size={13} /></Action></div></article>)}</div></div>}
        <p className="fresh-revision-method-note">{revisionDashboard?.method_note || "Recommendations only use information available in your account."}</p>
      </>}
    </Surface>
    <Surface className="fresh-revision-browser">
      <div className="fresh-revision-controls">
        <label className="fresh-search"><Search size={16} /><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Find a question, topic or paper" aria-label="Search saved questions" /></label>
        <Field label="Subject"><select value={subject} onChange={(e) => setSubject(e.target.value)}><option value="all">All subjects</option>{subjects.map((name) => <option value={name} key={name}>{name}</option>)}</select></Field>
        <Field label="Sort"><select value={sort} onChange={(e) => setSort(e.target.value)}><option value="recent">Recently saved</option><option value="subject">Subject</option><option value="topic">Topic</option></select></Field>
        <Field label="Attempt status"><select value={attemptFilter} onChange={(e) => setAttemptFilter(e.target.value)}><option value="all">All saved</option><option value="never">Never attempted</option><option value="review">Needs review</option><option value="correct">Last attempt correct</option></select></Field>
        <span className="fresh-result-count" role="status" aria-live="polite">{bookmarksLoading || bookmarksError ? "— results" : `${visible.length} results`}</span>
        {hasActiveRevisionFilters && <Action variant="quiet" className="fresh-filter-clear" onClick={() => { setQuery(""); setSubject("all"); setSort("recent"); setAttemptFilter("all"); }}><X size={14} /> Clear filters</Action>}
      </div>
      {bookmarksLoading && !bookmarks.length
        ? <div className="fresh-loading-panel" role="status" aria-live="polite"><div className="fresh-loading-lines" aria-hidden="true"><span /><span /><span /></div><p>Loading saved questions…</p></div>
        : bookmarksError && !bookmarks.length
          ? <BlankSlate icon={CircleAlert} title="Revision queue unavailable" body="Saved questions could not be loaded. AcadBud has not assumed that your queue is empty." action={<Action variant="outline" onClick={() => { void retryBookmarks().catch(() => {}); }}>Retry bookmarks <RefreshCw size={14} /></Action>} />
          : visible.length
            ? <div className="fresh-revision-list">{visible.map((item, i) => <article className="fresh-revision-entry" key={item.id}>
              <div className="fresh-revision-number">{String(i + 1).padStart(2, "0")}</div>
              <div className="fresh-revision-copy">
                <div className="fresh-revision-tags">
                  {item.subject_name && <Tag tone="sage">{item.subject_name}</Tag>}
                  {item.exam_year && <Tag>{item.exam_year}</Tag>}
                  {item.exam_type && <Tag>{String(item.exam_type).replaceAll("-", " ")}</Tag>}
                  {item.question_no && <Tag>Q{item.question_no}</Tag>}
                  {item.marks != null && <Tag>{item.marks} marks</Tag>}
                  {item.category && <Tag tone={item.category === "pyq" ? "sage" : "oak"}>{item.category === "pyq" ? "Official PYQ" : "Practice"}</Tag>}
                </div>
                <MathContent as="div" className="fresh-revision-question">{item.question_text || "Question text unavailable."}</MathContent>
                {item.options?.length > 0 && <ol className="fresh-choice-list" type="A">{item.options.map((option, optionIndex) => <li key={option.key || optionIndex}><b>{option.key || String.fromCharCode(65 + optionIndex)}.</b> <MathContent>{option.text ?? String(option)}</MathContent></li>)}</ol>}
                {item.matrix_data?.length > 0 && <div className="fresh-matrix-table"><table><tbody>{item.matrix_data.map((row, rowIndex) => <tr key={rowIndex}>{row.map((cell, cellIndex) => <td key={cellIndex}><MathContent>{String(cell ?? "")}</MathContent></td>)}</tr>)}</tbody></table></div>}
                {item.image_url && <img className="fresh-question-diagram fresh-revision-diagram" src={String(item.image_url).startsWith("http") ? item.image_url : `${API}${item.image_url}`} alt={`Diagram for ${item.question_no ? `question ${item.question_no}` : "saved question"}`} loading="lazy" decoding="async" />}
                <small>{item.topic_name || "Topic not specified"}{item.paper_code ? ` · ${item.paper_code}` : ""}</small>
                <div className="fresh-revision-attempt-status">{Number(item.attempt_count) > 0 ? <><Tag tone={item.last_attempt_outcome === "correct" ? "sage" : ["incorrect", "needs_review"].includes(item.last_attempt_outcome) ? "clay" : "default"}>{String(item.last_attempt_outcome || "unverified").replaceAll("_", " ")}</Tag><small>{item.attempt_count} saved attempt{Number(item.attempt_count) === 1 ? "" : "s"}{item.last_attempted_at ? ` · last ${formatDateTime(item.last_attempted_at)}` : ""}</small></> : <Tag>Not attempted yet</Tag>}</div>
              </div>
              <div className="fresh-revision-actions">
                <Action variant="outline" onClick={() => setPage("papers", { subject_id: item.subject_id || null, topic_id: item.topic_id || null })} disabled={!item.topic_id}>Open question <ArrowUpRight size={14} /></Action>
                <Action variant="quiet" onClick={() => { const aiContext = createQuestionStudyContext({ question: item, subjectName: item.subject_name, topicName: item.topic_name, sourcePage: "Revision Queue", returnPage: "bookmarks", initialInstruction: "Help me revise the concepts involved in this saved question. Explain the method and suggest what I should review, without presenting an unverified answer as official." }); w.openStudyCompanionWithContext?.(aiContext); }}><Sparkles size={14} /> Ask Companion</Action>
                <Action variant="quiet" onClick={() => removeSavedQuestion(item)} disabled={Boolean(removingBookmarks[String(item.id)])}>{removingBookmarks[String(item.id)] ? <><RefreshCw size={14} /> Removing…</> : <><X size={14} /> Remove</>}</Action>
              </div>
            </article>)}</div>
            : <BlankSlate icon={Bookmark} title={bookmarks.length ? "No saved questions match" : "Your revision queue is empty"} body={bookmarks.length ? "Try another search or clear the current filters to find saved work." : "Save questions from Question lab to collect them here for focused revision."} action={bookmarks.length ? <Action variant="quiet" onClick={() => { setQuery(""); setSubject("all"); setAttemptFilter("all"); setSort("recent"); }}>Clear filters</Action> : <Action onClick={() => setPage("papers")}><FileQuestion size={15} /> Explore PYQs</Action>} />}
    </Surface>
  </div>;
}

function FreshImports({ w }) {
  const {
    imports = [], importsLoading, importsError, importsStale, retryImports,
    consent, setConsent, uploadPDF, loadImports, context, runAction, workspaceApi,
    questionBankApi,
  } = w;
  const isAdmin = Boolean(context?.is_platform_admin);
  const [expanded, setExpanded] = useState({});
  const [candidateCategories, setCandidateCategories] = useState({});
  const [candidateColleges, setCandidateColleges] = useState({});
  const [reviewTopics, setReviewTopics] = useState([]);
  const [reviewTopicsLoading, setReviewTopicsLoading] = useState(false);
  const [reviewTopicsError, setReviewTopicsError] = useState("");
  const topicRequestRef = useRef(0);

  const loadReviewTopics = useCallback(async () => {
    const requestId = ++topicRequestRef.current;
    setReviewTopicsLoading(true);
    setReviewTopicsError("");
    try {
      if (typeof questionBankApi?.listSubjects !== "function" || typeof questionBankApi?.getSubjectSyllabus !== "function") {
        throw new Error("Canonical topic lookup is unavailable in this workspace.");
      }
      const subjectResult = await questionBankApi.listSubjects();
      const availableSubjects = Array.isArray(subjectResult)
        ? subjectResult
        : Array.isArray(subjectResult?.items)
          ? subjectResult.items
          : null;
      if (!availableSubjects) throw new Error("The subject catalogue returned an unexpected response.");

      const outcomes = await Promise.allSettled(availableSubjects.map(async (subject) => {
        const detail = await questionBankApi.getSubjectSyllabus(subject.id);
        return (detail.units || []).flatMap((unit) => (unit.topics || []).map((topic) => ({
          id: topic.id,
          name: topic.name,
          code: topic.code,
          unit: unit.title,
          unitNumber: unit.number,
          subjectCode: subject.code,
          subjectName: subject.name,
        })));
      }));
      const failedCount = outcomes.filter((outcome) => outcome.status === "rejected").length;
      if (failedCount) {
        throw new Error(`Canonical topics could not be refreshed for ${failedCount} subject${failedCount === 1 ? "" : "s"}. Retry before approving a question.`);
      }
      const topics = outcomes.flatMap((outcome) => outcome.value)
        .filter((topic) => topic.id != null && String(topic.name || "").trim());
      if (requestId === topicRequestRef.current) setReviewTopics(topics);
      return topics;
    } catch (error) {
      if (requestId === topicRequestRef.current) {
        setReviewTopicsError(error?.message || "Canonical topics could not be loaded.");
        setReviewTopics([]);
      }
      throw error;
    } finally {
      if (requestId === topicRequestRef.current) setReviewTopicsLoading(false);
    }
  }, [questionBankApi]);

  useEffect(() => {
    if (isAdmin) void loadReviewTopics().catch(() => {});
    return () => { topicRequestRef.current += 1; };
  }, [isAdmin, loadReviewTopics]);

  return <div className="fresh-workspace" data-workspace="paper-intake">
    <PageHeader page="imports" title="Paper intake" description="PDF extraction creates private candidates. Nothing enters the shared question bank without an authorized human review." actions={<Action variant="outline" onClick={() => { void loadImports().catch(() => {}); }}><RefreshCw size={15} /> Refresh jobs</Action>} />
    <StaleDataNotices items={[{ stale: importsStale, label: "import history", retry: retryImports }]} />
    <div className="fresh-intake-layout">
      <Surface className="fresh-upload-station">
        <span className="fresh-upload-glyph"><Upload size={22} /></span>
        <Eyebrow>INGESTION WORKFLOW</Eyebrow>
        <h2>Bring in a paper.</h2>
        <p>PDF only · up to 10 MB · maximum 80 pages. Scanned PDFs require the OCR worker extras.</p>
        <form onSubmit={uploadPDF}>
          <label className="fresh-file-drop"><FileText size={22} /><b>Select a PDF file</b><span>Choose a local file to queue for processing.</span><input type="file" name="file" accept="application/pdf,.pdf" required /></label>
          <label className="fresh-consent"><input type="checkbox" checked={consent} onChange={(event) => setConsent(event.target.checked)} required /><span>I understand extracted text may be sent to Gemini to draft question candidates, and I will review the output before use.</span></label>
          <Action type="submit" disabled={!consent}><Upload size={15} /> Upload and queue PDF</Action>
        </form>
      </Surface>
      <main className="fresh-import-queue">
        <Surface>
          <div className="fresh-section-title"><div><Eyebrow>JOB HISTORY</Eyebrow><h2>Processing queue</h2><p>{isAdmin ? "Platform admins can review pending drafts across accounts." : "Your uploads are private to your account."}</p></div><Tag>{importsLoading || importsError ? "— jobs" : `${imports.length} jobs`}</Tag></div>
          {importsLoading && !imports.length ? <div className="fresh-loading-panel" role="status" aria-live="polite"><div className="fresh-loading-lines" aria-hidden="true"><span /><span /><span /></div><p>Loading import history…</p></div>
            : importsError && !imports.length ? <BlankSlate icon={CircleAlert} title="Import history unavailable" body="The request failed, so AcadBud cannot confirm whether any PDFs have been queued." action={<Action variant="outline" onClick={() => { void retryImports().catch(() => {}); }}>Retry history <RefreshCw size={14} /></Action>} />
              : imports.length ? imports.map((job) => {
                const summary = job.result_summary && typeof job.result_summary === "object" ? job.result_summary : {};
                const candidates = Array.isArray(summary.questions) ? summary.questions : [];
                const warnings = Array.isArray(summary.warnings) ? summary.warnings.filter((item) => typeof item === "string" && item.trim()).slice(0, 10) : [];
                const sourcePages = Array.isArray(summary.source_pages) ? [...new Set(summary.source_pages.filter((page) => Number.isInteger(page) && page > 0))].sort((a, b) => a - b) : [];
                return <article className="fresh-import-job" key={job.id}>
                  <div className="fresh-import-job-icon"><FileText size={17} /></div>
                  <div className="fresh-import-job-main">
                    <div className="fresh-import-title-row"><b>{job.original_filename}</b><Tag tone={job.status === "needs_review" || job.status === "failed" ? "clay" : job.status === "imported" || job.status === "reviewed" ? "sage" : "default"}>{String(job.status || "unknown").replaceAll("_", " ")}</Tag></div>
                    <small>Added {formatDateTime(job.created_at)}{isAdmin && job.user_email ? ` · ${job.user_email}` : ""}</small>
                    {job.error_message && <p className="fresh-inline-error" role="alert">{job.error_message}</p>}
                    {job.result_summary && <p>{candidates.length} {candidates.length === 1 ? "candidate" : "candidates"} · {summary.used_ocr ? "OCR used · " : ""}{job.status === "needs_review" ? "human review required" : String(job.status).replaceAll("_", " ")}</p>}
                    {summary.text_truncated === true && <div className="fresh-import-warning" role="alert"><b>Extraction input was truncated.</b><span>Only the beginning of the extracted text was sent for candidate drafting. Later pages may be missing; check the original PDF before approving or treating this list as complete.</span></div>}
                    {warnings.length > 0 && <div className="fresh-import-extraction-warnings"><b>Extraction warnings</b><ul>{warnings.map((warning, index) => <li key={`${job.id}-warning-${index}`}>{warning}</li>)}</ul>{Array.isArray(summary.warnings) && summary.warnings.filter((item) => typeof item === "string" && item.trim()).length > warnings.length && <small>Additional warnings omitted from this summary.</small>}</div>}
                    {sourcePages.length > 0 && <p className="fresh-import-source-pages"><b>Pages reported by extraction:</b> {sourcePages.join(", ")}</p>}
                    {job.status === "needs_review" && <div className="fresh-candidate-stack">
                      {candidates.length === 0 ? <BlankSlate icon={FileQuestion} title="No question candidates extracted" body="The worker returned no reviewable questions for this PDF. Check the extraction warnings and original document; nothing has been added to the shared question bank." /> : candidates.map((candidate, index) => {
                        const key = `${job.id}-${index}`;
                        const expandedNow = Boolean(expanded[key]);
                        const status = String(candidate.review_status || "").toLowerCase();
                        return <section className="fresh-candidate" key={key}>
                          <button className="fresh-candidate-head" type="button" onClick={() => setExpanded((state) => ({ ...state, [key]: !state[key] }))} aria-expanded={expandedNow}>
                            <span><b>Candidate {index + 1}</b><small>{candidate.page_reference ? `Page ${candidate.page_reference} · ` : "Page not identified · "}{candidate.marks != null ? `${candidate.marks} marks · ` : "Marks not identified · "}{candidate.review_status || "Review needed"}</small></span><ChevronDown size={15} />
                          </button>
                          {candidate.review_status ? (expandedNow ? <div className="fresh-reviewed-candidate"><Tag tone={status === "accepted" ? "sage" : status === "rejected" ? "clay" : "default"}>{String(candidate.review_status).replaceAll("_", " ")}</Tag><MathContent as="div" className="fresh-candidate-math-preview">{candidate.question_text || "No extracted question text."}</MathContent>{candidate.imported_question_id != null && <small>Added as question #{candidate.imported_question_id}.</small>}{status === "rejected" && <small>Not added to the shared question bank.</small>}</div> : null)
                            : expandedNow && isAdmin ? <div className="fresh-candidate-review-body">
                              <div className="fresh-candidate-draft-preview"><Eyebrow>EXTRACTED DRAFT / REVIEW BEFORE IMPORT</Eyebrow><MathContent as="div" className="fresh-candidate-math-preview">{candidate.question_text || "No extracted question text."}</MathContent>{candidate.page_reference && <small>Page reference reported by extraction: {candidate.page_reference}</small>}</div>
                              <form className="fresh-candidate-form" onSubmit={(event) => {
                                event.preventDefault();
                                const form = new FormData(event.currentTarget);
                                runAction(() => workspaceApi.imports.review(job.id, {
                                  candidate_index: index,
                                  accepted: true,
                                  topic_id: Number(form.get("topic_id")),
                                  exam_year: Number(form.get("exam_year")),
                                  exam_type: form.get("exam_type"),
                                  question_no: form.get("question_no"),
                                  question_text: form.get("question_text"),
                                  marks: Number(form.get("marks")),
                                  category: form.get("category"),
                                  college: form.get("category") === "practice" ? String(form.get("college") || "").trim() : null,
                                }), "Candidate approved and question added.").then(loadImports);
                              }}>
                                <Field label="Question text"><textarea name="question_text" rows="3" required defaultValue={candidate.question_text || ""} /></Field>
                                <Field label="Canonical syllabus topic" hint="Choose a real topic from the current catalogue; the numeric ID is submitted automatically.">
                                  <select name="topic_id" defaultValue="" required disabled={reviewTopicsLoading || Boolean(reviewTopicsError) || !reviewTopics.length}>
                                    <option value="" disabled>{reviewTopicsLoading ? "Loading canonical topics…" : reviewTopicsError ? "Topic catalogue unavailable" : reviewTopics.length ? "Choose a syllabus topic" : "No canonical topics available"}</option>
                                    {reviewTopics.map((topic) => <option key={topic.id} value={topic.id}>{[topic.subjectCode, topic.subjectName, topic.unit, topic.name].filter(Boolean).join(" · ")}</option>)}
                                  </select>
                                </Field>
                                {reviewTopicsError && <div className="fresh-import-topic-error" role="alert"><span>{reviewTopicsError}</span><Action variant="outline" onClick={() => { void loadReviewTopics().catch(() => {}); }} disabled={reviewTopicsLoading}>Retry topic list <RefreshCw size={13} /></Action></div>}
                                {!reviewTopicsLoading && !reviewTopicsError && !reviewTopics.length && <p className="fresh-review-note" role="status">No canonical topics are available in this catalogue. Candidate approval is disabled until a valid topic can be selected.</p>}
                                <div className="fresh-form-grid">
                                  <Field label="Exam year"><input name="exam_year" type="number" min="1990" max="2100" defaultValue={candidate.exam_year ?? ""} required /></Field>
                                  <Field label="Question no."><input name="question_no" maxLength="10" defaultValue={candidate.question_no ?? ""} required /></Field>
                                  <Field label="Marks"><input name="marks" type="number" min="0" max="100" defaultValue={candidate.marks ?? ""} required /></Field>
                                  <Field label="Exam type"><select name="exam_type" defaultValue={candidate.exam_type || ""} required><option value="" disabled>Select verified type</option><option value="end-sem">End-sem</option><option value="mid-sem">Mid-sem</option><option value="quiz">Quiz</option><option value="class-test">Class test</option></select></Field>
                                  <Field label="Category"><select name="category" value={candidateCategories[key] || ""} onChange={(event) => setCandidateCategories((state) => ({ ...state, [key]: event.target.value }))} required><option value="" disabled>Select question category</option><option value="pyq">Official PYQ</option><option value="practice">Practice</option></select></Field>
                                  {candidateCategories[key] === "practice" && <Field label="College name" hint="Required to keep college practice questions scoped correctly."><input name="college" maxLength="100" value={candidateColleges[key] || ""} onChange={(event) => setCandidateColleges((state) => ({ ...state, [key]: event.target.value }))} required /></Field>}
                                </div>
                                <div className="fresh-form-actions"><Action type="submit" disabled={reviewTopicsLoading || Boolean(reviewTopicsError) || !reviewTopics.length}><Check size={14} /> Approve & add</Action><Action variant="quiet" onClick={() => runAction(() => workspaceApi.imports.review(job.id, { candidate_index: index, accepted: false }), "Candidate rejected.").then(loadImports)}>Reject</Action></div>
                              </form>
                            </div> : expandedNow ? <div className="fresh-candidate-review-body"><MathContent as="div" className="fresh-candidate-math-preview">{candidate.question_text || "No extracted question text."}</MathContent><p className="fresh-review-note">An authorized platform administrator must approve this candidate before it enters the shared question bank.</p></div> : null}
                        </section>;
                      })}
                    </div>}
                  </div>
                </article>;
              }) : <BlankSlate icon={FileText} title="No imported papers yet" body="Your upload history and processing outcomes will appear here." />}
        </Surface>
      </main>
    </div>
  </div>;
}

function FreshSettings({ w }) {
  const { user, context, theme, setTheme, palette = "lavender-orbit", setPalette, setOnboardingOpen, logout } = w;
  const [health, setHealth] = useState("Checking");
  const [healthAttempt, setHealthAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    fetch(`${API}/health`)
      .then((response) => {
        if (!response.ok) throw new Error("unavailable");
        return response.json();
      })
      .then((data) => {
        if (active) setHealth(data.status === "ok" && data.database === "connected" ? "Connected" : "Unknown");
      })
      .catch(() => { if (active) setHealth("Unavailable"); });
    return () => { active = false; };
  }, [healthAttempt]);

  return <div className="fresh-workspace" data-workspace="preferences">
    <PageHeader page="settings" title="Your preferences" description="Make AcadBud feel like your space. Choose a colour palette and display mode that works for you." />
    <div className="fresh-settings-layout">
      <aside className="fresh-settings-nav"><Eyebrow>SETTINGS</Eyebrow><a href="#account">Account</a><a href="#study-context">Study context</a><a href="#appearance">Appearance</a><a href="#connection">Connection</a></aside>
      <main className="fresh-settings-content">
        <Surface id="account">
          <div className="fresh-section-title"><div><Eyebrow>ACCOUNT IDENTITY</Eyebrow><h2>Your account</h2></div><span className="fresh-account-avatar">{String(user?.email || "A").slice(0, 1).toUpperCase()}</span></div>
          <div className="fresh-settings-row"><span>Email</span><b>{user?.email || "—"}</b></div>
          <div className="fresh-settings-row"><span>College</span><b>{context?.college?.name || context?.student_selection?.college_name || "Not selected"}</b></div>
          <div className="fresh-settings-row"><span>Class membership</span><b>{context?.classes?.length ? context.classes.map((item) => `${item.branch} · ${item.admission_year}`).join(", ") : "No linked class"}</b></div>
          <div className="fresh-settings-row"><span>Faculty assignments</span><b>{context?.faculty_assignments?.length || 0}</b></div>
        </Surface>
        {!context?.is_platform_admin && <Surface id="study-context">
          <div className="fresh-section-title"><div><Eyebrow>ACADEMIC CONTEXT</Eyebrow><h2>Study context</h2></div><Tag tone={context?.student_selection?.access_request_status === "approved" ? "sage" : "default"}>{context?.student_selection?.access_request_status || "Public catalogue"}</Tag></div>
          <p className="fresh-body-copy">Choose which published college syllabus to explore. This does not grant class-only access; membership is approved separately.</p>
          <Action variant="outline" onClick={() => setOnboardingOpen(true)}>Edit college and cohort <ArrowRight size={15} /></Action>
          {context?.student_selection?.access_request_status === "pending" && <p className="fresh-status-copy">Your request for class access is awaiting review.</p>}
          {context?.student_selection?.access_request_status === "rejected" && <p className="fresh-status-copy">Your previous access request was declined. The public catalogue remains available.</p>}
        </Surface>}
        <Surface id="appearance" className="fresh-appearance-surface">
          <div className="fresh-section-title"><div><Eyebrow>MAKE IT YOURS</Eyebrow><h2>Appearance</h2><p>Your choices are saved in this browser and apply across the workspace.</p></div><span className="fresh-appearance-mark"><PaletteIcon size={18} /></span></div>
          <section className="fresh-appearance-group" aria-labelledby="display-mode-title">
            <div className="fresh-appearance-group-head"><h3 id="display-mode-title">Display mode</h3><p>Choose Light, Dark, or follow your device.</p></div>
            <div className="fresh-theme-grid fresh-mode-grid" role="group" aria-label="Display mode">
              {[["system", "System", "Follows your device"], ["light", "Light", "Bright and airy"], ["dark", "Dark", "Easy on the eyes"]].map(([value, label, description]) => <button type="button" className={theme === value ? "active" : ""} key={value} onClick={() => setTheme(value)} aria-pressed={theme === value}><span className={`fresh-theme-swatch swatch-${value}`} /><b>{label}</b><small>{description}</small>{theme === value && <CheckCircle2 size={16} aria-hidden="true" />}</button>)}
            </div>
          </section>
          <section className="fresh-appearance-group" aria-labelledby="colour-palette-title">
            <div className="fresh-appearance-group-head"><h3 id="colour-palette-title">Colour palette</h3><p>Six palettes, each designed for both light and dark mode.</p></div>
            <div className="fresh-theme-grid fresh-palette-grid" role="group" aria-label="Colour palette">
              {PALETTE_OPTIONS.map((item) => <button type="button" className={palette === item.value ? "active" : ""} key={item.value} onClick={() => setPalette?.(item.value)} aria-pressed={palette === item.value} aria-label={`${item.label}: ${item.description}`}>
                <span className="fresh-theme-swatch fresh-palette-swatch" style={{ "--palette-swatch-bg": item.background, "--palette-swatch-primary": item.primary, "--palette-swatch-secondary": item.secondary }} aria-hidden="true" />
                <b>{item.label}</b><small>{item.description}</small>{palette === item.value && <CheckCircle2 size={16} aria-hidden="true" />}
              </button>)}
            </div>
          </section>
        </Surface>
        <Surface id="connection">
          <div className="fresh-section-title"><div><Eyebrow>SERVICE STATUS</Eyebrow><h2>Connection</h2></div><Tag tone={health === "Connected" ? "sage" : health === "Unavailable" ? "clay" : "default"}>{health}</Tag></div>
          <div className="fresh-settings-row"><span>API health</span><b><span className={`fresh-connection-dot${health === "Connected" ? " online" : ""}`} />{health}</b></div>
          <div className="fresh-settings-row"><span>API origin</span><code>{API}</code></div>
          <p className="fresh-data-note">Never place database credentials, Gemini secrets or Supabase service-role keys in frontend environment variables.</p>
          {health === "Unavailable" && <Action variant="outline" onClick={() => { setHealth("Checking"); setHealthAttempt((attempt) => attempt + 1); }}>Retry connection check <RefreshCw size={14} /></Action>}
          <Action variant="danger" onClick={logout}>Sign out <ArrowUpRight size={14} /></Action>
        </Surface>
      </main>
    </div>
  </div>;
}

export default function FreshWorkspacePages({ workspace: w }) {
  switch (w.page) {
    case "home": return w.context?.is_college_admin && !w.context?.is_platform_admin ? <FreshCollegeAdmin workspace={w} /> : <FreshHome w={w} />;
    case "subjects": return <FreshSyllabus w={w} />;
    case "papers": return <FreshPYQs w={w} />;
    case "deadlines": return <FreshDeadlines w={w} />;
    case "planner": return <FreshPlanner w={w} />;
    case "announcements": return <FreshAnnouncements w={w} />;
    case "ai": return <FreshAI w={w} />;
    case "imports": return <FreshImports w={w} />;
    case "bookmarks": return <FreshBookmarks w={w} />;
    case "settings": return <FreshSettings w={w} />;
    default: return <div className="fresh-workspace"><PageHeader page="home" eyebrow="WORKSPACE / UNAVAILABLE" title="This destination is unavailable." description="Your access and workspace links have not been changed." /><Surface><BlankSlate icon={CircleAlert} title="Return to your workspace" body="This destination is not available in the current route configuration." action={<Action onClick={() => w.setPage("home")}><ArrowRight size={15} /> Back to overview</Action>} /></Surface></div>;
  }
}
