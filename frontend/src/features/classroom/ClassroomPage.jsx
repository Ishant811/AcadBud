import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowRight, BookOpenCheck, CalendarClock, Check, CheckCircle2, ChevronDown,
  CircleAlert, ClipboardCheck, FileQuestion, LoaderCircle, Plus, RefreshCw,
  Search, ShieldCheck, Users, X,
} from "lucide-react";

function localDateTime(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (part) => String(part).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function toISOStringOrNull(value) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function prettyDate(value) {
  if (!value) return "No deadline";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Date unavailable";
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(date);
}

function formatStatus(value) {
  return String(value || "unknown").replaceAll("_", " ");
}

function StatusTag({ children, tone = "default" }) {
  return <span className={`fresh-tag tag-${tone}`}>{children}</span>;
}

function ClassroomAction({ children, onClick, type = "button", variant = "solid", disabled = false }) {
  return <button type={type} className={`fresh-action fresh-action-${variant}`} onClick={onClick} disabled={disabled}>{children}</button>;
}

function FormField({ label, hint, children, className = "" }) {
  return <label className={`fresh-field ${className}`}><span>{label}</span>{children}{hint && <small>{hint}</small>}</label>;
}

function PageHeading({ eyebrow, title, description, actions }) {
  return <header className="fresh-page-head"><div className="fresh-heading-copy"><span className="fresh-overline">{eyebrow}</span><h1>{title}</h1><p>{description}</p></div>{actions && <div className="fresh-page-actions">{actions}</div>}</header>;
}

function Message({ kind = "info", children, onRetry }) {
  return <div className={`fresh-classroom-message is-${kind}`} role={kind === "error" ? "alert" : "status"}><span>{kind === "error" ? <CircleAlert size={17} /> : <CheckCircle2 size={17} />}</span><div>{children}</div>{onRetry && <button type="button" onClick={onRetry}>Retry</button>}</div>;
}

function StudentAssessments({ api, navigate }) {
  const [items, setItems] = useState([]);
  const [scopeAvailable, setScopeAvailable] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState(null);
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const response = await api.studentAssessments();
      setItems(response.items || []);
      setScopeAvailable(response.scope_available !== false);
      setError("");
    } catch (cause) {
      setError(cause?.message || "Assignments could not be loaded.");
    } finally {
      setLoading(false);
    }
  }, [api]);

  useEffect(() => { void load(); }, [load]);

  const openAttempt = (attemptId) => navigate(`/quiz-lab/${encodeURIComponent(attemptId)}`);
  const start = async (assessment) => {
    setBusyId(assessment.id);
    setNotice("");
    try {
      const attempt = await api.start(assessment.id);
      if (!attempt?.id) throw new Error("The server did not return an attempt ID. Refresh assignments before trying again.");
      openAttempt(attempt.id);
    } catch (cause) {
      setNotice(cause?.message || "This assessment could not be started.");
      await load();
    } finally {
      setBusyId(null);
    }
  };

  return <div className="fresh-classroom-stack">
    {notice && <Message kind="error">{notice}</Message>}
    {error && <Message kind="error" onRetry={() => { void load(); }}>{error}</Message>}
    {!loading && !error && !scopeAvailable && <section className="fresh-surface fresh-classroom-empty"><span className="fresh-classroom-empty-icon"><Users size={21} /></span><h2>No active class linked</h2><p>Your account does not currently have an active student membership. Once your class access is approved, assessments published to that cohort will appear here.</p></section>}
    {loading && !items.length && <section className="fresh-surface"><div className="fresh-loading-lines" aria-hidden="true"><span /><span /><span /></div><p className="fresh-status-copy">Loading class assessments…</p></section>}
    {!loading && !error && scopeAvailable && items.length === 0 && <section className="fresh-surface fresh-classroom-empty"><span className="fresh-classroom-empty-icon"><ClipboardCheck size={21} /></span><h2>Your assessment list is clear</h2><p>Published quizzes and class assessments for your active cohort will show here, along with deadlines, attempts and results.</p></section>}
    {items.map((assessment) => {
      const latest = assessment.latest_attempt;
      const active = assessment.active_attempt_id;
      const canReview = Boolean(latest?.id && ["submitted", "timed_out"].includes(latest.status));
      const state = assessment.availability_state;
      return <article className="fresh-surface fresh-classroom-student-card" key={assessment.id}>
        <div className="fresh-classroom-card-main">
          <div className="fresh-classroom-card-icon"><ClipboardCheck size={19} /></div>
          <div className="fresh-classroom-card-copy">
            <div className="fresh-classroom-card-title"><h2>{assessment.title}</h2><StatusTag tone={state === "open" ? "sage" : state === "expired" || state === "closed" ? "clay" : "default"}>{formatStatus(state)}</StatusTag></div>
            <p>{assessment.subject_name} · {assessment.question_count} questions · {assessment.duration_minutes ? `${assessment.duration_minutes} min` : "Untimed"}</p>
            {assessment.instructions && <p className="fresh-classroom-instructions">{assessment.instructions}</p>}
            <div className="fresh-classroom-meta"><span><CalendarClock size={14} /> Due {prettyDate(assessment.due_at)}</span><span><RefreshCw size={14} /> {assessment.my_attempt_count}/{assessment.attempt_limit} attempts used</span>{latest?.score_percent != null && <span><CheckCircle2 size={14} /> Latest {Math.round(latest.score_percent)}%</span>}{assessment.best_score_percent != null && <span>Best {Math.round(assessment.best_score_percent)}%</span>}</div>
          </div>
        </div>
        <div className="fresh-classroom-card-actions">
          {active && <ClassroomAction onClick={() => openAttempt(active)}><ArrowRight size={15} /> Resume assessment</ClassroomAction>}
          {!active && assessment.can_start && <ClassroomAction onClick={() => { void start(assessment); }} disabled={busyId === assessment.id}>{busyId === assessment.id ? <LoaderCircle size={15} className="fresh-classroom-spin" /> : <ArrowRight size={15} />}{busyId === assessment.id ? "Opening…" : latest ? "Start another attempt" : "Start assessment"}</ClassroomAction>}
          {canReview && <ClassroomAction variant="outline" onClick={() => openAttempt(latest.id)}><BookOpenCheck size={15} /> Review latest result</ClassroomAction>}
          {!active && !assessment.can_start && !canReview && <span className="fresh-status-copy">{state === "upcoming" ? "Not available yet" : state === "expired" ? "Submission window ended" : state === "closed" ? "Assessment closed" : "No attempts available"}</span>}
        </div>
      </article>;
    })}
    {!loading && items.length > 0 && <div className="fresh-classroom-bottom-action"><ClassroomAction variant="outline" onClick={() => { void load(); }}><RefreshCw size={14} /> Refresh assessments</ClassroomAction></div>}
  </div>;
}

function FacultyAssessments({ api, context }) {
  const assignments = useMemo(() => {
    const seen = new Set();
    return (context?.faculty_assignments || []).filter((item) => {
      const key = `${item.cohort_id}:${item.subject_id}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }, [context?.faculty_assignments]);
  const [scopeKey, setScopeKey] = useState("");
  const [assessments, setAssessments] = useState([]);
  const [questions, setQuestions] = useState([]);
  const [questionQuery, setQuestionQuery] = useState("");
  const [selectedIds, setSelectedIds] = useState([]);
  const [title, setTitle] = useState("");
  const [instructions, setInstructions] = useState("");
  const [duration, setDuration] = useState("30");
  const [attemptLimit, setAttemptLimit] = useState("1");
  const [availableFrom, setAvailableFrom] = useState("");
  const [dueAt, setDueAt] = useState("");
  const [publishImmediately, setPublishImmediately] = useState(true);
  const [editing, setEditing] = useState(null);
  const [loading, setLoading] = useState(true);
  const [questionsLoading, setQuestionsLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [expandedResults, setExpandedResults] = useState({});
  const [results, setResults] = useState({});
  const [resultsLoading, setResultsLoading] = useState({});
  const [actionBusyId, setActionBusyId] = useState(null);

  useEffect(() => {
    if (!scopeKey && assignments.length) setScopeKey(`${assignments[0].cohort_id}:${assignments[0].subject_id}`);
  }, [assignments, scopeKey]);

  const scope = assignments.find((item) => `${item.cohort_id}:${item.subject_id}` === scopeKey) || null;

  const loadAssessments = useCallback(async () => {
    setLoading(true);
    try {
      const response = await api.facultyAssessments();
      setAssessments(response.items || []);
      setError("");
    } catch (cause) {
      setError(cause?.message || "Classroom assessments could not be loaded.");
    } finally {
      setLoading(false);
    }
  }, [api]);

  useEffect(() => { void loadAssessments(); }, [loadAssessments]);

  useEffect(() => {
    if (!scope) {
      setQuestions([]);
      return undefined;
    }
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setQuestionsLoading(true);
      try {
        const response = await api.questions({ cohortId: scope.cohort_id, subjectId: scope.subject_id, search: questionQuery, limit: 150 });
        if (!cancelled) setQuestions(response.items || []);
      } catch (cause) {
        if (!cancelled) {
          setQuestions([]);
          setError(cause?.message || "The question bank could not be loaded for this teaching scope.");
        }
      } finally {
        if (!cancelled) setQuestionsLoading(false);
      }
    }, questionQuery.trim() ? 240 : 0);
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [api, scope?.cohort_id, scope?.subject_id, questionQuery]);

  const resetForm = () => {
    setEditing(null);
    setSelectedIds([]);
    setTitle("");
    setInstructions("");
    setDuration("30");
    setAttemptLimit("1");
    setAvailableFrom("");
    setDueAt("");
    setPublishImmediately(true);
    setError("");
    setNotice("");
  };

  const beginEdit = (assessment) => {
    const matchingScope = assignments.find((item) => item.cohort_id === assessment.cohort_id && item.subject_id === assessment.subject_id);
    if (matchingScope) setScopeKey(`${matchingScope.cohort_id}:${matchingScope.subject_id}`);
    setEditing(assessment);
    setSelectedIds(assessment.question_ids || []);
    setTitle(assessment.title || "");
    setInstructions(assessment.instructions || "");
    setDuration(assessment.duration_minutes == null ? "" : String(assessment.duration_minutes));
    setAttemptLimit(String(assessment.attempt_limit || 1));
    setAvailableFrom(localDateTime(assessment.available_from));
    setDueAt(localDateTime(assessment.due_at));
    setPublishImmediately(false);
    setError("");
    setNotice("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const toggleQuestion = (id) => setSelectedIds((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id]);

  const saveAssessment = async (event) => {
    event.preventDefault();
    if (!scope) {
      setError("Choose an assigned subject and cohort first.");
      return;
    }
    if (selectedIds.length < 1 || selectedIds.length > 100) {
      setError("Select between 1 and 100 questions for this assessment.");
      return;
    }
    if (!title.trim()) {
      setError("Add an assessment title.");
      return;
    }
    if (availableFrom && dueAt && new Date(availableFrom) >= new Date(dueAt)) {
      setError("The due time must be later than the availability time.");
      return;
    }
    const body = {
      cohort_id: scope.cohort_id,
      subject_id: scope.subject_id,
      title: title.trim(),
      instructions: instructions.trim() || null,
      question_ids: selectedIds,
      duration_minutes: duration.trim() ? Number(duration) : null,
      attempt_limit: Number(attemptLimit),
      available_from: toISOStringOrNull(availableFrom),
      due_at: toISOStringOrNull(dueAt),
      publish_immediately: publishImmediately && !editing,
    };
    setSaving(true);
    setError("");
    setNotice("");
    try {
      let successMessage;
      if (editing) {
        await api.update(editing.id, {
          title: body.title,
          instructions: body.instructions,
          question_ids: body.question_ids,
          duration_minutes: body.duration_minutes,
          attempt_limit: body.attempt_limit,
          available_from: body.available_from,
          due_at: body.due_at,
        });
        successMessage = "Draft changes saved.";
      } else {
        const created = await api.create(body);
        successMessage = created.status === "published" ? "Assessment published to the selected cohort." : "Draft saved. Publish it when it is ready.";
      }
      resetForm();
      setNotice(successMessage);
      await loadAssessments();
    } catch (cause) {
      setError(cause?.message || "The assessment could not be saved.");
    } finally {
      setSaving(false);
    }
  };

  const runAssessmentAction = async (assessment, action) => {
    setActionBusyId(assessment.id);
    setError("");
    setNotice("");
    try {
      if (action === "publish") await api.publish(assessment.id);
      if (action === "close") await api.close(assessment.id);
      setNotice(action === "publish" ? `“${assessment.title}” is now published.` : `“${assessment.title}” has been closed.`);
      await loadAssessments();
    } catch (cause) {
      setError(cause?.message || `Could not ${action} this assessment.`);
    } finally {
      setActionBusyId(null);
    }
  };

  const toggleResults = async (assessment) => {
    const nextOpen = !expandedResults[assessment.id];
    setExpandedResults((current) => ({ ...current, [assessment.id]: nextOpen }));
    if (!nextOpen || results[assessment.id]) return;
    setResultsLoading((current) => ({ ...current, [assessment.id]: true }));
    try {
      const response = await api.results(assessment.id);
      setResults((current) => ({ ...current, [assessment.id]: response }));
    } catch (cause) {
      setError(cause?.message || "Results could not be loaded for this assessment.");
      setExpandedResults((current) => ({ ...current, [assessment.id]: false }));
    } finally {
      setResultsLoading((current) => ({ ...current, [assessment.id]: false }));
    }
  };

  const scopeAssessments = assessments.filter((item) => !scope || (item.cohort_id === scope.cohort_id && item.subject_id === scope.subject_id));

  return <div className="fresh-workspace" data-workspace="classroom-assessments">
    <PageHeading eyebrow="TEACH / ASSESS" title="Classroom assessments" description="Build a cohort assessment from the existing question bank, publish it to your class and inspect results within your teaching scope." actions={<ClassroomAction variant="outline" onClick={() => { void loadAssessments(); }} disabled={loading}><RefreshCw size={15} /> Refresh</ClassroomAction>} />
    {notice && <Message>{notice}</Message>}
    {error && <Message kind="error">{error}</Message>}
    {assignments.length === 0 && !context?.is_platform_admin && <section className="fresh-surface fresh-classroom-empty"><span className="fresh-classroom-empty-icon"><ShieldCheck size={21} /></span><h2>No active teaching assignment</h2><p>Classroom assessment authoring is scoped to active faculty assignments. Ask a platform administrator to assign a cohort and subject before creating or publishing assessments.</p></section>}
    {assignments.length === 0 && context?.is_platform_admin && <section className="fresh-surface fresh-classroom-empty"><span className="fresh-classroom-empty-icon"><ShieldCheck size={21} /></span><h2>Administrator view</h2><p>This screen's authoring workflow requires an explicit cohort and subject scope. To create assessments here, add an active teaching assignment for the target cohort and subject; platform-wide reporting remains available through the authorized backend endpoint.</p></section>}
    {assignments.length > 0 && <>
      <section className="fresh-surface fresh-classroom-builder">
        <div className="fresh-section-title"><div><span className="fresh-overline">ASSESSMENT BUILDER</span><h2>{editing ? "Edit draft" : "Create an assessment"}</h2><p>Questions are snapshotted when you save, so later question-bank edits do not silently change an already-created attempt.</p></div><StatusTag>{selectedIds.length} selected</StatusTag></div>
        <form onSubmit={saveAssessment}>
          <FormField label="Assigned subject and cohort"><select value={scopeKey} onChange={(event) => { if (editing) resetForm(); setScopeKey(event.target.value); }} required><option value="">Choose teaching scope</option>{assignments.map((item) => <option key={item.assignment_id || `${item.cohort_id}:${item.subject_id}`} value={`${item.cohort_id}:${item.subject_id}`}>{item.subject_code ? `${item.subject_code} · ` : ""}{item.subject_name} — {item.college_name}, {item.branch} {item.admission_year}</option>)}</select><small>Only scopes granted to your account are available.</small></FormField>
          <div className="fresh-form-grid">
            <FormField label="Assessment title"><input value={title} onChange={(event) => setTitle(event.target.value)} maxLength={180} minLength={3} placeholder="e.g. Unit 2 — Differential Equations" required /></FormField>
            <FormField label="Time limit in minutes" hint="Leave blank for an untimed assessment."><input type="number" min="1" max="180" value={duration} onChange={(event) => setDuration(event.target.value)} placeholder="No timer" /></FormField>
            <FormField label="Attempts allowed"><select value={attemptLimit} onChange={(event) => setAttemptLimit(event.target.value)}>{[1, 2, 3, 4, 5].map((value) => <option key={value} value={value}>{value} {value === 1 ? "attempt" : "attempts"}</option>)}</select></FormField>
            <FormField label="Available from (optional)"><input type="datetime-local" value={availableFrom} onChange={(event) => setAvailableFrom(event.target.value)} /></FormField>
            <FormField label="Due at (optional)"><input type="datetime-local" value={dueAt} onChange={(event) => setDueAt(event.target.value)} /></FormField>
          </div>
          <FormField label="Instructions (optional)"><textarea rows="3" maxLength={5000} value={instructions} onChange={(event) => setInstructions(event.target.value)} placeholder="Add rules, scope or submission instructions for students." /></FormField>
          <div className="fresh-classroom-question-picker">
            <div className="fresh-classroom-picker-head"><div><h3><FileQuestion size={16} /> Choose questions</h3><p>Select 1–100 questions from the accessible question bank for this subject.</p></div><span>{selectedIds.length}/100</span></div>
            <label className="fresh-search"><Search size={16} /><input value={questionQuery} onChange={(event) => setQuestionQuery(event.target.value)} placeholder="Search question text…" aria-label="Search assessment questions" /></label>
            {selectedIds.length > 0 && <div className="fresh-classroom-selected-questions"><span>Selected question IDs</span><div>{selectedIds.slice().sort((a, b) => a - b).map((id) => <button key={id} type="button" onClick={() => toggleQuestion(id)} aria-label={`Remove question ${id}`} title={`Remove question ${id}`}>#{id} <X size={12} /></button>)}</div></div>}
            {questionsLoading ? <p className="fresh-status-copy">Loading accessible questions…</p> : questions.length === 0 ? <p className="fresh-status-copy">No questions found in this assigned subject. Check the subject's question-bank coverage or change the search.</p> : <div className="fresh-classroom-question-list">{questions.map((question) => {
              const selected = selectedIds.includes(question.id);
              return <label className={`fresh-classroom-question-choice${selected ? " is-selected" : ""}`} key={question.id}>
                <input type="checkbox" checked={selected} disabled={!selected && selectedIds.length >= 100} onChange={() => toggleQuestion(question.id)} />
                <span className="fresh-classroom-question-choice-copy"><strong>#{question.id} · {question.topic_name}</strong><span>{question.question_text}</span><small>{question.exam_year || "Year n/a"} · {question.exam_type || question.category || "Question"} · {question.marks ?? "—"} marks</small></span>
                <span className="fresh-classroom-verification" title="Answer and solution verification status"><StatusTag tone={question.answer_verified ? "sage" : "clay"}>{question.answer_verified ? "Answer verified" : "Answer review"}</StatusTag></span>
              </label>;
            })}</div>}
            <p className="fresh-data-note">Only accessible questions from the selected subject can be included. During an attempt, answer keys are withheld; unverified and written answers are not assigned fabricated correctness scores.</p>
          </div>
          {!editing && <label className="fresh-classroom-publish-toggle"><input type="checkbox" checked={publishImmediately} onChange={(event) => setPublishImmediately(event.target.checked)} /><span><strong>Publish immediately</strong><small>Students in this cohort can start when the availability window opens. Turn this off to save a draft first.</small></span></label>}
          {editing && <Message>Editing draft #{editing.id}. Published assessments cannot be changed; save the draft, then publish it from the list.</Message>}
          <div className="fresh-form-actions"><ClassroomAction type="submit" disabled={saving || !scope || selectedIds.length < 1}>{saving ? <LoaderCircle size={15} className="fresh-classroom-spin" /> : editing ? <Check size={15} /> : <Plus size={15} />}{saving ? "Saving…" : editing ? "Save draft changes" : publishImmediately ? "Create and publish" : "Save draft"}</ClassroomAction>{editing && <ClassroomAction variant="outline" onClick={resetForm}>Cancel editing</ClassroomAction>}</div>
        </form>
      </section>
      <section className="fresh-surface fresh-classroom-list-panel">
        <div className="fresh-section-title"><div><span className="fresh-overline">ASSESSMENT REGISTER</span><h2>Your assessments</h2><p>Manage drafts, close published assessments and inspect submission results.</p></div><StatusTag>{scopeAssessments.length} records</StatusTag></div>
        {loading && !assessments.length ? <div className="fresh-loading-lines" aria-hidden="true"><span /><span /><span /></div> : scopeAssessments.length === 0 ? <div className="fresh-classroom-inline-empty"><ClipboardCheck size={19} /><span>No assessments in this teaching scope yet. Create one above to get started.</span></div> : <div className="fresh-classroom-assessment-list">{scopeAssessments.map((assessment) => <article className="fresh-classroom-assessment-row" key={assessment.id}>
          <div className="fresh-classroom-assessment-row-head"><div><div className="fresh-classroom-card-title"><h3>{assessment.title}</h3><StatusTag tone={assessment.status === "published" ? "sage" : assessment.status === "closed" || assessment.status === "archived" ? "clay" : "default"}>{formatStatus(assessment.status)}</StatusTag></div><p>{assessment.subject_name} · {assessment.cohort_label} · {assessment.question_count} questions · {assessment.duration_minutes ? `${assessment.duration_minutes} min` : "Untimed"}</p><small>{assessment.students_started} students started · {assessment.completed_attempt_count} completed attempts{assessment.due_at ? ` · Due ${prettyDate(assessment.due_at)}` : " · No due time"}</small></div><button type="button" className="fresh-classroom-expand" aria-expanded={Boolean(expandedResults[assessment.id])} onClick={() => { void toggleResults(assessment); }}>{expandedResults[assessment.id] ? "Hide results" : "View results"}<ChevronDown size={15} /></button></div>
          <div className="fresh-classroom-assessment-actions">{assessment.status === "draft" && <><ClassroomAction variant="outline" onClick={() => beginEdit(assessment)}><BookOpenCheck size={14} /> Edit draft</ClassroomAction><ClassroomAction onClick={() => { void runAssessmentAction(assessment, "publish"); }} disabled={actionBusyId === assessment.id}>{actionBusyId === assessment.id ? <LoaderCircle size={14} className="fresh-classroom-spin" /> : <Check size={14} />} Publish</ClassroomAction></>}{assessment.status === "published" && <ClassroomAction variant="outline" onClick={() => { void runAssessmentAction(assessment, "close"); }} disabled={actionBusyId === assessment.id}><X size={14} /> Close assessment</ClassroomAction>}</div>
          {expandedResults[assessment.id] && <div className="fresh-classroom-results-panel">{resultsLoading[assessment.id] ? <p className="fresh-status-copy">Loading cohort results…</p> : results[assessment.id] ? <>
            <div className="fresh-classroom-results-heading"><strong>{results[assessment.id].student_results?.length || 0} participating students</strong><span>Topic accuracy counts only verified gradable choice answers.</span></div>
            {results[assessment.id].student_results?.length ? <div className="fresh-classroom-results-table-wrap"><table className="fresh-classroom-results-table"><thead><tr><th>Student</th><th>Attempts</th><th>Latest outcome</th><th>Best score</th></tr></thead><tbody>{results[assessment.id].student_results.map((student) => <tr key={student.user_id}><td><strong>{student.display_name}</strong><small>{student.email}</small></td><td>{student.attempt_count}</td><td>{student.latest_status === "in_progress" ? "In progress" : student.latest_score_percent == null ? formatStatus(student.latest_status) : `${Math.round(student.latest_score_percent)}%`}</td><td>{student.best_score_percent == null ? "—" : `${Math.round(student.best_score_percent)}%`}</td></tr>)}</tbody></table></div> : <p className="fresh-status-copy">No students have started this assessment yet.</p>}
            {results[assessment.id].topic_results?.length > 0 && <div className="fresh-classroom-topic-results"><h4>Topic-level performance</h4>{results[assessment.id].topic_results.map((topic) => <div key={`${topic.topic_id}-${topic.topic_name}`}><span>{topic.topic_name}</span><strong>{topic.accuracy_percent == null ? "Not enough gradable answers" : `${topic.accuracy_percent}% accuracy`}</strong><small>{topic.gradable_answers} gradable · {topic.needs_review + topic.unverified + topic.unanswered} review/ungraded</small></div>)}</div>}
            <p className="fresh-data-note">{results[assessment.id].method_note}</p>
          </> : <p className="fresh-status-copy">No results loaded.</p>}</div>}
        </article>)}</div>}
      </section>
    </>}
  </div>;
}

export default function ClassroomPage({ workspace }) {
  const navigate = useNavigate();
  const context = workspace?.context || {};
  const api = workspace?.workspaceApi?.classroom;
  const isFaculty = Boolean(context.is_platform_admin || (context.faculty_assignments || []).length);

  if (!api) {
    return <div className="fresh-workspace" data-workspace="classroom-assessments"><PageHeading eyebrow="TEACH / ASSESS" title="Classroom assessments" description="A scoped classroom assessment workflow." /><Message kind="error">The classroom API is not available in this workspace. Refresh the application and try again.</Message></div>;
  }

  if (!isFaculty) return <div className="fresh-workspace" data-workspace="classroom-assessments">
    <>
      <PageHeading eyebrow="LEARN / ASSESS" title="Class assignments" description="Take quizzes published by your faculty, review your results, and use feedback to decide what to revise next." actions={<ClassroomAction variant="outline" onClick={() => navigate("/quiz-lab")}><BookOpenCheck size={15} /> Open Quiz Lab</ClassroomAction>} />
      <StudentAssessments api={api} navigate={navigate} />
    </>
  </div>;

  return <FacultyAssessments api={api} context={context} />;
}
