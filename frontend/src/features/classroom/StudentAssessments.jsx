import { WorkspaceLoading } from "@/components/ui/WorkspacePrimitives.jsx";

import { useCallback, useEffect, useState } from "react";

import { ArrowRight, BookOpenCheck, CalendarClock, CheckCircle2, ClipboardCheck, LoaderCircle, RefreshCw, Users } from "lucide-react";
import { StatusTag, ClassroomAction, Message } from "./ClassroomUI.jsx";
import { prettyDate, formatStatus } from "./classroomDates.js";

export default function StudentAssessments({ api, navigate }) {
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
    {loading && !items.length && <WorkspaceLoading variant="list" label="Loading class assessments" />}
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
