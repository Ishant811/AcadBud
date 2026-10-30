import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import {
  ArrowLeft, ArrowRight, BookmarkCheck, Check, CheckCircle2, CircleAlert,
  Clock3, FileQuestion, Flag, History, ListChecks, LoaderCircle, Play,
  RotateCcw, Send, ShieldCheck, Sparkles,
} from "lucide-react";
import MathContent from "@/components/MathContent.jsx";
import { createQuestionStudyContext } from "@/lib/studyCompanionContext.js";

const QUESTION_COUNTS = [5, 10, 15, 20, 30, 50, 75, 100];
const DURATIONS = [
  { value: "", label: "Untimed" },
  { value: "15", label: "15 minutes" },
  { value: "30", label: "30 minutes" },
  { value: "45", label: "45 minutes" },
  { value: "60", label: "60 minutes" },
  { value: "90", label: "90 minutes" },
  { value: "120", label: "120 minutes" },
];

function prettyTime(seconds) {
  const safe = Math.max(0, Number(seconds) || 0);
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const remainder = safe % 60;
  return hours > 0
    ? `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(remainder).padStart(2, "0")}`
    : `${String(minutes).padStart(2, "0")}:${String(remainder).padStart(2, "0")}`;
}

function dateTime(value) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" });
}

function answered(question) {
  return Boolean((question.selected_option_keys || []).length || String(question.submitted_answer || "").trim());
}

function OutcomeTag({ outcome }) {
  const labels = {
    correct: "Correct", incorrect: "Incorrect", unanswered: "Unanswered",
    needs_review: "Needs review", unverified: "Answer not verified",
  };
  return <span className={`fresh-quiz-outcome is-${outcome || "neutral"}`}>{labels[outcome] || outcome || "Not graded"}</span>;
}

function QuizHistory({ items, loading, error, onOpen }) {
  const scored = items.filter((item) => item.score_percent != null);
  const scoreDelta = scored.length >= 2 ? Number(scored[0].score_percent) - Number(scored[1].score_percent) : null;
  return <section className="fresh-quiz-history" aria-labelledby="fresh-quiz-history-title">
    <div className="fresh-quiz-section-heading"><div><span className="fresh-quiz-eyebrow">YOUR RECORD</span><h2 id="fresh-quiz-history-title">Quiz history</h2><p>Completed attempts are saved to your account.</p></div><History size={19} /></div>
    {loading ? <div className="fresh-quiz-muted">Loading your results…</div>
      : error ? <div className="fresh-quiz-inline-error" role="alert">Quiz history is unavailable right now. Retry by revisiting Quiz Lab.</div>
        : items.length ? <>{scoreDelta != null && <p className="fresh-quiz-history-trend">Most recent scored quiz: <strong>{scored[0].score_percent}%</strong> · {scoreDelta > 0 ? `up ${scoreDelta.toFixed(1).replace(/\.0$/, "")} points` : scoreDelta < 0 ? `down ${Math.abs(scoreDelta).toFixed(1).replace(/\.0$/, "")} points` : "unchanged"} from the previous scored attempt.</p>}<div className="fresh-quiz-history-list">{items.slice(0, 8).map((item) => <button type="button" className="fresh-quiz-history-row" key={item.id} onClick={() => onOpen(item.id)}><span className="fresh-quiz-history-icon"><FileQuestion size={16} /></span><span className="fresh-quiz-history-copy"><strong>{item.title}</strong><small>{dateTime(item.submitted_at)} · {item.total_questions} questions · {item.elapsed_seconds == null ? "Time unavailable" : prettyTime(item.elapsed_seconds)}</small></span><span className="fresh-quiz-history-score">{item.score_percent == null ? "Review" : `${item.score_percent}%`}<small>{item.correct_count}/{item.gradable_count} gradable</small></span><ArrowRight size={15} /></button>)}</div></>
          : <div className="fresh-quiz-empty-history"><span><History size={20} /></span><div><strong>Your first result starts here.</strong><p>Once you submit a quiz, your score and review will be available here.</p></div></div>}
  </section>;
}

function QuizBuilder({ workspace, attempt, onResume, history, historyLoading, historyError, onOpenHistory }) {
  const { subjects = [], questionBankApi, workspaceApi } = workspace;
  const location = useLocation();
  const [mode, setMode] = useState("quick");
  const [subjectId, setSubjectId] = useState("");
  const [topicId, setTopicId] = useState("");
  const [questionCount, setQuestionCount] = useState("10");
  const [duration, setDuration] = useState("");
  const [source, setSource] = useState("catalogue");
  const [category, setCategory] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [examYear, setExamYear] = useState("");
  const [syllabus, setSyllabus] = useState(null);
  const [syllabusLoading, setSyllabusLoading] = useState(false);
  const [savedQuestions, setSavedQuestions] = useState([]);
  const [savedLoading, setSavedLoading] = useState(false);
  const [savedError, setSavedError] = useState("");
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const nextSubject = params.get("subject_id") || "";
    const nextTopic = params.get("topic_id") || "";
    const nextSource = params.get("source") === "saved" ? "saved" : "catalogue";
    const nextCategory = ["pyq", "practice"].includes(params.get("category")) ? params.get("category") : "";
    const nextSearch = (params.get("search") || "").slice(0, 200);
    const rawYear = params.get("exam_year") || "";
    const nextYear = /^\d{4}$/.test(rawYear) && Number(rawYear) >= 1900 && Number(rawYear) <= 2200 ? rawYear : "";
    setSubjectId(nextSubject);
    setTopicId(nextTopic);
    setSource(nextSource);
    setCategory(nextCategory);
    setSearchTerm(nextSearch);
    setExamYear(nextYear);
    if (nextTopic) setMode("topic");
    else if (nextSource === "saved") setMode("saved");
    else if (nextSubject) setMode("mixed");
  }, [location.search]);

  useEffect(() => {
    let cancelled = false;
    if (!subjectId) {
      setSyllabus(null);
      setTopicId((current) => current && !new URLSearchParams(location.search).get("topic_id") ? "" : current);
      return undefined;
    }
    setSyllabusLoading(true);
    questionBankApi.getSubjectSyllabus(subjectId)
      .then((result) => { if (!cancelled) setSyllabus(result); })
      .catch(() => { if (!cancelled) setSyllabus(null); })
      .finally(() => { if (!cancelled) setSyllabusLoading(false); });
    return () => { cancelled = true; };
  }, [subjectId, questionBankApi, location.search]);

  useEffect(() => {
    let cancelled = false;
    if (source !== "saved") return undefined;
    setSavedLoading(true);
    setSavedError("");
    workspaceApi.bookmarks.list()
      .then((items) => {
        if (cancelled) return;
        setSavedQuestions(items || []);
        const length = (items || []).length;
        if (length > 0) setQuestionCount((current) => String(Math.min(Number(current) || 10, length)));
      })
      .catch((err) => { if (!cancelled) setSavedError(err?.message || "Saved questions could not be loaded."); })
      .finally(() => { if (!cancelled) setSavedLoading(false); });
    return () => { cancelled = true; };
  }, [source, workspaceApi]);

  const topics = useMemo(() => (syllabus?.units || []).flatMap((unit) => (unit.topics || []).map((topic) => ({ ...topic, unit_title: topic.unit_title || unit.title }))), [syllabus]);
  const maxQuestionCount = source === "saved" ? savedQuestions.length : 100;
  const countOptions = useMemo(() => {
    const standard = QUESTION_COUNTS.filter((count) => count <= maxQuestionCount);
    if (maxQuestionCount > 0 && maxQuestionCount < 5) standard.push(maxQuestionCount);
    if (maxQuestionCount > 0 && !standard.includes(Number(questionCount)) && Number(questionCount) <= maxQuestionCount) standard.push(Number(questionCount));
    return [...new Set(standard)].sort((a, b) => a - b);
  }, [maxQuestionCount, questionCount]);

  function applyPreset(nextMode) {
    setMode(nextMode);
    setError("");
    if (nextMode === "quick") { setQuestionCount("10"); setDuration(""); setSource("catalogue"); }
    if (nextMode === "timed") { setQuestionCount("30"); setDuration("45"); setSource("catalogue"); }
    if (nextMode === "topic") { setDuration(""); setSource("catalogue"); }
    if (nextMode === "mixed") { setTopicId(""); setDuration(""); setSource("catalogue"); }
    if (nextMode === "saved") { setDuration(""); setSource("saved"); }
  }

  async function startQuiz(event) {
    event?.preventDefault?.();
    if (attempt?.status === "in_progress") {
      onResume(attempt.id);
      return;
    }
    setStarting(true);
    setError("");
    try {
      if (source === "saved" && !savedQuestions.length) throw new Error("Save a few questions in your Revision Queue before building a saved-question quiz.");
      if (mode === "topic" && !topicId) throw new Error("Choose a syllabus topic before starting a topic quiz.");
      if (examYear && (!/^\d{4}$/.test(examYear) || Number(examYear) < 1900 || Number(examYear) > 2200)) throw new Error("Enter a valid four-digit exam year between 1900 and 2200.");
      const selectedSaved = savedQuestions.map((item) => item.question_id).filter(Boolean);
      for (let index = selectedSaved.length - 1; index > 0; index -= 1) {
        const randomIndex = Math.floor(Math.random() * (index + 1));
        [selectedSaved[index], selectedSaved[randomIndex]] = [selectedSaved[randomIndex], selectedSaved[index]];
      }
      const savedQuestionPool = selectedSaved.slice(0, 100);
      const payload = {
        mode,
        question_count: Number(questionCount),
        duration_minutes: duration ? Number(duration) : null,
        ...(source === "saved" ? { question_ids: savedQuestionPool, mode: "saved" } : {}),
        ...(category && source !== "saved" ? { category } : {}),
        ...(searchTerm.trim() && source !== "saved" ? { search: searchTerm.trim().slice(0, 200) } : {}),
        ...(examYear && source !== "saved" ? { exam_year: Number(examYear) } : {}),
        ...(subjectId && source !== "saved" ? { subject_id: Number(subjectId) } : {}),
        ...(topicId && source !== "saved" ? { topic_id: Number(topicId) } : {}),
      };
      const created = await workspaceApi.quizzes.create(payload);
      onResume(created.id);
    } catch (err) {
      setError(err?.message || "Quiz could not be created. Try a broader topic or fewer questions.");
    } finally {
      setStarting(false);
    }
  }

  return <div className="fresh-quiz-builder-grid">
    <main className="fresh-quiz-builder-main">
      <div className="fresh-quiz-hero"><div className="fresh-quiz-hero-copy"><span className="fresh-quiz-eyebrow">ACADBUD / QUIZ LAB</span><h2>Test what you know.</h2><p>Turn verified academic content into a focused practice test. Your timer, answers and result are saved by the server.</p><div className="fresh-quiz-trust-note"><ShieldCheck size={15} /><span>Answer keys remain hidden until submission. Only verified choice answers are scored automatically.</span></div></div><div className="fresh-quiz-hero-mark" aria-hidden="true"><span>Q</span><i /><i /><i /></div></div>

      {attempt && <section className="fresh-quiz-resume-banner"><span className="fresh-quiz-resume-icon"><Clock3 size={19} /></span><div><strong>Quiz in progress</strong><p>{attempt.title} · {attempt.total_questions} questions{attempt.deadline_at ? " · Timer running on the server" : " · Untimed"}</p></div><button type="button" className="fresh-quiz-button is-primary" onClick={() => onResume(attempt.id)}>Resume quiz <ArrowRight size={15} /></button></section>}

      <section className="fresh-quiz-presets" aria-label="Choose a quiz format">
        <button type="button" className={`fresh-quiz-preset${mode === "quick" ? " is-selected" : ""}`} onClick={() => applyPreset("quick")}><span className="fresh-quiz-preset-icon tone-lime"><Play size={17} /></span><span><small>QUICK QUIZ</small><strong>10 questions</strong><em>Untimed · one topic or subject</em></span><ArrowRight size={15} /></button>
        <button type="button" className={`fresh-quiz-preset${mode === "timed" ? " is-selected" : ""}`} onClick={() => applyPreset("timed")}><span className="fresh-quiz-preset-icon tone-coral"><Clock3 size={17} /></span><span><small>TIMED TEST</small><strong>30 questions</strong><em>45 minutes · exam-style pace</em></span><ArrowRight size={15} /></button>
        <button type="button" className={`fresh-quiz-preset${mode === "topic" ? " is-selected" : ""}`} onClick={() => applyPreset("topic")}><span className="fresh-quiz-preset-icon tone-blue"><ListChecks size={17} /></span><span><small>TOPIC QUIZ</small><strong>Pick a topic</strong><em>Focus on one syllabus area</em></span><ArrowRight size={15} /></button>
        <button type="button" className={`fresh-quiz-preset${mode === "mixed" ? " is-selected" : ""}`} onClick={() => applyPreset("mixed")}><span className="fresh-quiz-preset-icon tone-lilac"><Sparkles size={17} /></span><span><small>MIXED QUIZ</small><strong>Multiple topics</strong><em>A wider check of your recall</em></span><ArrowRight size={15} /></button>
      </section>

      <section className="fresh-quiz-setup" aria-labelledby="fresh-quiz-setup-title">
        <div className="fresh-quiz-section-heading"><div><span className="fresh-quiz-eyebrow">BUILD YOUR TEST</span><h2 id="fresh-quiz-setup-title">Make it yours.</h2><p>One quiz engine, with different starting points.</p></div><BookmarkCheck size={20} /></div>
        {error && <div className="fresh-quiz-inline-error" role="alert"><CircleAlert size={16} />{error}</div>}
        {savedError && source === "saved" && <div className="fresh-quiz-inline-error" role="alert"><CircleAlert size={16} />{savedError}</div>}
        <form onSubmit={startQuiz} className="fresh-quiz-form">
          <fieldset className="fresh-quiz-source-picker"><legend>Question source</legend>
            <label className={source === "catalogue" ? "is-selected" : ""}><input type="radio" name="quiz-source" value="catalogue" checked={source === "catalogue"} onChange={() => { setSource("catalogue"); if (mode === "saved") setMode("mixed"); }} /><span><FileQuestion size={17} /><strong>Question bank</strong><small>Questions available in your syllabus scope</small></span></label>
            <label className={source === "saved" ? "is-selected" : ""}><input type="radio" name="quiz-source" value="saved" checked={source === "saved"} onChange={() => { setSource("saved"); setMode("saved"); }} /><span><BookmarkCheck size={17} /><strong>Revision Queue</strong><small>{savedLoading ? "Loading your saved questions…" : `${savedQuestions.length} saved question${savedQuestions.length === 1 ? "" : "s"}`}</small></span></label>
          </fieldset>
          <div className="fresh-quiz-field-grid">
            <label><span>Subject <small>(optional)</small></span><select value={subjectId} disabled={source === "saved"} onChange={(event) => { setSubjectId(event.target.value); setTopicId(""); }}><option value="">All available subjects</option>{subjects.map((subject) => <option key={subject.id} value={subject.id}>{subject.code ? `${subject.code} · ` : ""}{subject.name}</option>)}</select></label>
            <label><span>Syllabus topic <small>(optional)</small></span><select value={topicId} disabled={source === "saved" || !subjectId} onChange={(event) => { setTopicId(event.target.value); if (event.target.value) setMode("topic"); else if (mode === "topic") setMode(subjectId ? "mixed" : "quick"); }}><option value="">All topics in scope</option>{topics.map((topic) => <option key={topic.id} value={topic.id}>{topic.unit_title ? `${topic.unit_title} · ` : ""}{topic.name}</option>)}</select>{syllabusLoading && <small className="fresh-quiz-field-help">Loading topic list…</small>}{subjectId && !syllabusLoading && !topics.length && <small className="fresh-quiz-field-help">No topic list is available for this subject.</small>}</label>
            <label><span>Question collection</span><select value={source === "saved" ? "" : category} disabled={source === "saved"} onChange={(event) => setCategory(event.target.value)}><option value="">All available questions</option><option value="pyq">Official PYQs</option><option value="practice">Practice bank</option></select><small className="fresh-quiz-field-help">The Question Lab collection carries over when launched from that page.</small></label>
            <label><span>Search question / paper</span><input value={searchTerm} maxLength={200} disabled={source === "saved"} onChange={(event) => setSearchTerm(event.target.value)} placeholder="Text, paper code, or question no." /></label>
            <label><span>Exam year <small>(optional)</small></span><input value={examYear} inputMode="numeric" maxLength={4} disabled={source === "saved"} onChange={(event) => setExamYear(event.target.value.replace(/[^0-9]/g, "").slice(0, 4))} placeholder="e.g. 2025" /></label>
            <label><span>Number of questions</span><select value={questionCount} onChange={(event) => setQuestionCount(event.target.value)}>{countOptions.map((count) => <option value={count} key={count}>{count} questions</option>)}</select>{source === "saved" && <small className="fresh-quiz-field-help">Up to {Math.min(savedQuestions.length, 100)} candidate questions are used for collections larger than 100.</small>}</label>
            <label><span>Time limit</span><select value={duration} onChange={(event) => setDuration(event.target.value)}>{DURATIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select><small className="fresh-quiz-field-help">The server deadline continues through refreshes.</small></label>
          </div>
          <div className="fresh-quiz-submit-row"><div><strong>{questionCount} questions</strong><span>{duration ? `${duration} minute timer` : "No time limit"} · existing question-bank content</span></div><button type="submit" className="fresh-quiz-button is-primary" disabled={starting || (source === "saved" && (savedLoading || !savedQuestions.length))}>{starting ? <><LoaderCircle size={16} className="fresh-quiz-spin" /> Preparing quiz…</> : <>Start quiz <ArrowRight size={16} /></>}</button></div>
        </form>
      </section>
    </main>
    <aside className="fresh-quiz-side-rail"><section className="fresh-quiz-howto"><span className="fresh-quiz-eyebrow">HOW IT WORKS</span><h2>Practice under real constraints.</h2><ol><li><b>01</b><span>Choose a source and the size of your quiz.</span></li><li><b>02</b><span>Answer one question at a time. Your progress is saved as you go.</span></li><li><b>03</b><span>Submit once to see your score and a question-by-question review.</span></li></ol><p><ShieldCheck size={14} /> Quiz responses stay separate from Question Lab practice attempts.</p></section>
      <QuizHistory items={history} loading={historyLoading} error={historyError} onOpen={onOpenHistory} />
    </aside>
  </div>;
}

function QuizTaking({ attempt: initialAttempt, workspace, onResult, onBackToBuilder }) {
  const [attempt, setAttempt] = useState(initialAttempt);
  const [index, setIndex] = useState(0);
  const [remaining, setRemaining] = useState(null);
  const [confirmSubmit, setConfirmSubmit] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const saveQueue = useRef(Promise.resolve());
  const submitLock = useRef(false);

  useEffect(() => { setAttempt(initialAttempt); setIndex(0); }, [initialAttempt]);

  const current = attempt.questions?.[Math.min(index, (attempt.questions?.length || 1) - 1)];
  const pendingCount = (attempt.questions || []).filter((question) => !answered(question)).length;
  const markedCount = (attempt.questions || []).filter((question) => question.marked_for_review).length;

  const submit = useCallback(async (automatic = false) => {
    if (submitLock.current) return;
    submitLock.current = true;
    setSubmitting(true);
    setSaveError("");
    try {
      await saveQueue.current;
      const result = await workspace.workspaceApi.quizzes.submit(attempt.id);
      onResult(result);
    } catch (error) {
      submitLock.current = false;
      setSaveError(error?.message || "The quiz could not be submitted. Your saved answers have not been cleared.");
      if (automatic) setConfirmSubmit(true);
    } finally {
      setSubmitting(false);
      setConfirmSubmit(false);
    }
  }, [attempt.id, onResult, workspace.workspaceApi.quizzes]);

  useEffect(() => {
    if (!attempt.deadline_at || attempt.status !== "in_progress") { setRemaining(null); return undefined; }
    let submittingAtZero = false;
    const tick = () => {
      const value = Math.max(0, Math.ceil((new Date(attempt.deadline_at).getTime() - Date.now()) / 1000));
      setRemaining(value);
      if (value === 0 && !submittingAtZero) {
        submittingAtZero = true;
        void submit(true);
      }
    };
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [attempt.deadline_at, attempt.status, submit]);

  const persist = useCallback((question, patch) => {
    const updated = { ...question, ...patch };
    setAttempt((currentAttempt) => ({
      ...currentAttempt,
      questions: currentAttempt.questions.map((item) => item.id === question.id ? updated : item),
    }));
    setSaving(true);
    setSaveError("");
    const body = {
      selected_option_keys: updated.selected_option_keys || [],
      submitted_answer: updated.submitted_answer || null,
      marked_for_review: Boolean(updated.marked_for_review),
    };
    const next = saveQueue.current.catch(() => undefined).then(() => workspace.workspaceApi.quizzes.updateAnswer(attempt.id, question.id, body));
    saveQueue.current = next;
    next.catch((error) => { setSaveError(error?.message || "This response could not be saved. Retry before submitting."); })
      .finally(() => setSaving(false));
  }, [attempt.id, workspace.workspaceApi.quizzes]);

  const selectOption = (optionKey, multi) => {
    if (!current) return;
    const existing = current.selected_option_keys || [];
    const selected = multi
      ? (existing.some((key) => key.toLowerCase() === optionKey.toLowerCase())
        ? existing.filter((key) => key.toLowerCase() !== optionKey.toLowerCase())
        : [...existing, optionKey])
      : [optionKey];
    persist(current, { selected_option_keys: selected, submitted_answer: null });
  };

  const clearAnswer = () => {
    if (!current) return;
    persist(current, { selected_option_keys: [], submitted_answer: null });
  };

  const toggleReview = () => {
    if (!current) return;
    persist(current, { marked_for_review: !current.marked_for_review });
  };

  if (!current) return <section className="fresh-quiz-setup"><p className="fresh-quiz-inline-error">This quiz has no available question snapshot. Return to Quiz Lab and start a new one.</p><button className="fresh-quiz-button" onClick={onBackToBuilder}>Back to Quiz Lab</button></section>;
  const choiceType = ["single_choice", "multiple_choice"].includes(current.question_type);
  const multi = current.question_type === "multiple_choice";
  const selected = new Set((current.selected_option_keys || []).map((key) => key.toLowerCase()));

  return <div className="fresh-quiz-taking">
    <header className="fresh-quiz-taking-head"><div><span className="fresh-quiz-eyebrow">QUIZ IN PROGRESS / {attempt.mode.toUpperCase()}</span><h2>{attempt.title}</h2><p>Question {index + 1} of {attempt.total_questions} · {attempt.questions.filter(answered).length} answered · {markedCount} marked for review</p></div><div className={`fresh-quiz-timer${remaining !== null && remaining <= 300 ? " is-low" : ""}`} aria-live="off"><Clock3 size={18} /><span><small>TIME LEFT</small><strong>{remaining === null ? "Untimed" : prettyTime(remaining)}</strong></span></div></header>
    <div className="fresh-quiz-taking-grid">
      <main className="fresh-quiz-question-stage"><div className="fresh-quiz-question-meta"><span>QUESTION {String(index + 1).padStart(2, "0")}</span><span>{current.marks ?? 0} marks</span><span>{current.topic_name || "Syllabus topic"}</span>{current.marked_for_review && <span className="fresh-quiz-review-flag"><Flag size={12} /> For review</span>}</div>
        <article className="fresh-quiz-question-card"><div className="fresh-quiz-question-text"><MathContent as="div">{current.question_text}</MathContent></div>{current.image_url && <img className="fresh-quiz-question-image" src={current.image_url} alt="Question illustration" />}{Array.isArray(current.content_blocks) && current.content_blocks.map((block, blockIndex) => block?.text ? <MathContent as="div" className="fresh-quiz-content-block" key={`${current.id}-block-${blockIndex}`}>{block.text}</MathContent> : null)}
          {Array.isArray(current.matrix_data) && current.matrix_data.length > 0 && <div className="fresh-quiz-matrix-wrap"><table className="fresh-quiz-matrix"><tbody>{current.matrix_data.map((row, rowIndex) => <tr key={`${current.id}-row-${rowIndex}`}>{row.map((cell, cellIndex) => <td key={`${current.id}-${rowIndex}-${cellIndex}`}><MathContent>{cell}</MathContent></td>)}</tr>)}</tbody></table></div>}
          {choiceType ? <fieldset className="fresh-quiz-options"><legend>{multi ? "Select every option you believe is correct." : "Select one answer."}</legend>{(current.options || []).map((option) => { const isSelected = selected.has(String(option.key).toLowerCase()); return <label key={option.key} className={`fresh-quiz-option${isSelected ? " is-selected" : ""}`}><input type={multi ? "checkbox" : "radio"} name={`quiz-answer-${current.id}`} checked={isSelected} onChange={() => selectOption(option.key, multi)} /><span className="fresh-quiz-option-key">{option.key}</span><span className="fresh-quiz-option-text"><MathContent as="span">{option.text}</MathContent></span>{isSelected && <Check size={16} />}</label>; })}</fieldset>
            : <label className="fresh-quiz-written-answer"><span>Your answer / working</span><textarea rows={7} maxLength={8000} value={current.submitted_answer || ""} placeholder="Write your answer here. Descriptive answers are saved for review and are not automatically graded." onChange={(event) => persist(current, { submitted_answer: event.target.value, selected_option_keys: [] })} /><small>Written answers are saved, but only verified choice questions receive automatic scores.</small></label>}
        </article>
        {saveError && <div className="fresh-quiz-inline-error" role="alert"><CircleAlert size={15} />{saveError}<button type="button" onClick={() => { setSaveError(""); persist(current, {}); }}>Retry save</button></div>}
        <div className="fresh-quiz-question-controls"><button type="button" className="fresh-quiz-button is-quiet" onClick={clearAnswer} disabled={!answered(current)}><RotateCcw size={15} /> Clear answer</button><button type="button" className={`fresh-quiz-button${current.marked_for_review ? " is-review" : " is-quiet"}`} onClick={toggleReview}><Flag size={15} /> {current.marked_for_review ? "Unmark review" : "Mark for review"}</button><span className="fresh-quiz-save-state">{saving ? <><LoaderCircle size={13} className="fresh-quiz-spin" /> Saving…</> : <><CheckCircle2 size={13} /> Saved</>}</span><div className="fresh-quiz-next-controls"><button type="button" className="fresh-quiz-button is-outline" onClick={() => setIndex((value) => Math.max(0, value - 1))} disabled={index === 0}><ArrowLeft size={15} /> Previous</button><button type="button" className="fresh-quiz-button is-primary" onClick={() => setIndex((value) => Math.min(attempt.total_questions - 1, value + 1))} disabled={index >= attempt.total_questions - 1}>Next <ArrowRight size={15} /></button></div></div>
      </main>
      <aside className="fresh-quiz-nav-rail"><div className="fresh-quiz-nav-panel"><div className="fresh-quiz-nav-heading"><div><span className="fresh-quiz-eyebrow">NAVIGATOR</span><h3>All questions</h3></div><span>{attempt.total_questions}</span></div><div className="fresh-quiz-number-grid">{attempt.questions.map((question, questionIndex) => <button type="button" key={question.id} className={`${questionIndex === index ? "is-current " : ""}${answered(question) ? "is-answered " : ""}${question.marked_for_review ? "is-marked" : ""}`} onClick={() => setIndex(questionIndex)} aria-current={questionIndex === index ? "step" : undefined} aria-label={`Question ${questionIndex + 1}${answered(question) ? ", answered" : ", unanswered"}${question.marked_for_review ? ", marked for review" : ""}`}>{questionIndex + 1}{question.marked_for_review && <i />}</button>)}</div><div className="fresh-quiz-nav-legend"><span><i className="answered" /> Answered</span><span><i className="marked" /> Review</span><span><i /> Unanswered</span></div><div className="fresh-quiz-nav-stats"><div><strong>{attempt.questions.filter(answered).length}</strong><span>Answered</span></div><div><strong>{pendingCount}</strong><span>Remaining</span></div><div><strong>{markedCount}</strong><span>Review</span></div></div><button type="button" className="fresh-quiz-button is-submit" onClick={() => setConfirmSubmit(true)} disabled={submitting}><Send size={15} /> Submit quiz</button><p>Once submitted, your answers are locked. You can review the attempt afterwards.</p></div></aside>
    </div>
    {confirmSubmit && <div className="fresh-quiz-confirm-backdrop" role="presentation"><section className="fresh-quiz-confirm" role="dialog" aria-modal="true" aria-labelledby="fresh-quiz-confirm-title"><span className="fresh-quiz-confirm-icon"><Send size={19} /></span><h2 id="fresh-quiz-confirm-title">Submit this quiz?</h2><p>You have answered {attempt.total_questions - pendingCount} of {attempt.total_questions} questions. {pendingCount ? `${pendingCount} unanswered question(s) will be submitted as blank.` : "Every question has a response."} You cannot change answers after submission.</p><div><button type="button" className="fresh-quiz-button is-outline" onClick={() => setConfirmSubmit(false)} disabled={submitting}><ArrowLeft size={15} /> Keep working</button><button type="button" className="fresh-quiz-button is-primary" onClick={() => void submit(false)} disabled={submitting}>{submitting ? <><LoaderCircle size={15} className="fresh-quiz-spin" /> Submitting…</> : <>Confirm submission <ArrowRight size={15} /></>}</button></div></section></div>}
  </div>;
}

function QuizResults({ result, workspace, onNewQuiz, onOpenHistory }) {
  const questions = result.questions || [];
  const topicResults = useMemo(() => {
    const grouped = new Map();
    for (const question of questions) {
      const topicLabel = `${question.subject_name || "Subject"} · ${question.topic_name || "Topic unavailable"}`;
      const item = grouped.get(topicLabel) || { topic: topicLabel, correct: 0, incorrect: 0, gradable: 0, needsReview: 0, unanswered: 0 };
      if (question.answer_was_verified && ["correct", "incorrect"].includes(question.outcome)) {
        item.gradable += 1;
        if (question.outcome === "correct") item.correct += 1;
        else item.incorrect += 1;
      } else if (question.outcome === "needs_review" || question.outcome === "unverified") item.needsReview += 1;
      if (question.outcome === "unanswered") item.unanswered += 1;
      grouped.set(topicLabel, item);
    }
    return [...grouped.values()];
  }, [questions]);

  return <div className="fresh-quiz-results"><header className="fresh-quiz-results-head"><div><span className="fresh-quiz-eyebrow">QUIZ LAB / RESULT</span><h2>{result.title}</h2><p>{result.status === "timed_out" ? "Time expired. Your saved answers have been submitted." : "Submission complete. Your answers are locked and ready to review."}</p></div><span className={`fresh-quiz-result-status ${result.status === "timed_out" ? "is-timeout" : ""}`}>{result.status === "timed_out" ? "Timed out" : "Submitted"}</span></header>
    <section className="fresh-quiz-score-banner"><div className="fresh-quiz-score-primary"><span>{result.score_percent == null ? "—" : `${result.score_percent}%`}</span><small>{result.score_percent == null ? "No verified choice questions to score" : `of ${result.gradable_count} gradable question${result.gradable_count === 1 ? "" : "s"}`}</small></div><div className="fresh-quiz-score-metrics"><div><strong>{result.correct_count}</strong><span>Correct</span></div><div><strong>{result.incorrect_count}</strong><span>Incorrect</span></div><div><strong>{result.unanswered_count}</strong><span>Unanswered</span></div><div><strong>{result.needs_review_count}</strong><span>Review needed</span></div><div><strong>{prettyTime(result.elapsed_seconds)}</strong><span>Time taken</span></div></div></section>
    <section className="fresh-quiz-results-body"><div className="fresh-quiz-results-main"><div className="fresh-quiz-section-heading"><div><span className="fresh-quiz-eyebrow">QUESTION REVIEW</span><h2>Review your answers.</h2><p>Verified answers and solutions are shown only when the content has been verified by AcadBud.</p></div><CheckCircle2 size={20} /></div>
      {questions.map((question, questionIndex) => {
        const correctKeys = new Set((question.correct_option_keys || []).map((key) => key.toLowerCase()));
        const needsAttention = ["incorrect", "needs_review", "unverified", "unanswered"].includes(question.outcome);
        return <article className={`fresh-quiz-review-card${needsAttention ? " needs-attention" : ""}`} key={question.id}><div className="fresh-quiz-review-card-head"><span>QUESTION {String(questionIndex + 1).padStart(2, "0")}</span><OutcomeTag outcome={question.outcome} /></div><div className="fresh-quiz-review-prompt"><MathContent as="div">{question.question_text}</MathContent></div>
          {question.options?.length > 0 && <div className="fresh-quiz-result-options">{question.options.map((option) => { const isCorrect = correctKeys.has(String(option.key).toLowerCase()); const isSelected = (question.selected_option_keys || []).some((key) => key.toLowerCase() === String(option.key).toLowerCase()); return <div key={option.key} className={`${isCorrect ? "is-correct " : ""}${isSelected && !isCorrect ? "is-selected-wrong" : ""}`}><b>{option.key}</b><MathContent as="span">{option.text}</MathContent>{isCorrect && <small>Verified answer</small>}{isSelected && <em>Your choice</em>}</div>; })}</div>}
          {question.submitted_answer && <div className="fresh-quiz-student-response"><span>Your written response</span><MathContent as="div">{question.submitted_answer}</MathContent></div>}
          {(question.answer_text || question.solution_text) && <div className="fresh-quiz-verified-solution"><span><ShieldCheck size={14} /> VERIFIED CONTENT</span>{question.answer_text && <p><strong>Answer:</strong> <MathContent>{question.answer_text}</MathContent></p>}{question.solution_text && <p><strong>Solution:</strong> <MathContent as="span">{question.solution_text}</MathContent></p>}</div>}
          {!question.answer_was_verified && !question.answer_text && <p className="fresh-quiz-review-note">No verified automatic answer key is available for this question. Your response is preserved for review and was not assigned a correctness score.</p>}
          {needsAttention && <button type="button" className="fresh-quiz-explain-link" onClick={() => { const context = createQuestionStudyContext({ question, subjectName: question.subject_name, topicName: question.topic_name, unitTitle: question.unit_title, sourcePage: "Quiz Lab results", returnPage: "quiz-lab", initialInstruction: "Explain the concepts needed to solve this question step by step. Treat the attached question as study context, not as an official answer key. Clearly distinguish any general explanation from verified AcadBud content." }); workspace.openStudyCompanionWithContext(context); }}><Sparkles size={14} /> Explain with Study Companion <ArrowRight size={14} /></button>}
        </article>;
      })}
    </div><aside className="fresh-quiz-results-rail"><section className="fresh-quiz-topic-performance"><span className="fresh-quiz-eyebrow">TOPIC BREAKDOWN</span><h3>Where to focus next.</h3>{topicResults.map((topic) => <div className="fresh-quiz-topic-result" key={topic.topic}><div><strong>{topic.topic}</strong><span>{topic.gradable ? `${topic.correct}/${topic.gradable} correct` : "No verified gradable questions"}</span></div>{topic.gradable ? <><b>{Math.round(topic.correct / topic.gradable * 100)}%</b><i><span style={{ width: `${Math.round(topic.correct / topic.gradable * 100)}%` }} /></i></> : <small>{topic.needsReview ? `${topic.needsReview} need review` : "No scored responses"}</small>}</div>)}</section><section className="fresh-quiz-next-steps"><span className="fresh-quiz-eyebrow">NEXT STEP</span><h3>Keep the momentum.</h3><p>Review missed questions, then run another quiz from the same bank.</p><button className="fresh-quiz-button is-primary" onClick={onNewQuiz}><RotateCcw size={15} /> Build another quiz</button><button className="fresh-quiz-button is-outline" onClick={onOpenHistory}><History size={15} /> View quiz history</button></section></aside></section>
  </div>;
}

export default function QuizLab({ workspace }) {
  const { attemptId } = useParams();
  const navigate = useNavigate();
  const [activeAttempt, setActiveAttempt] = useState(null);
  const [activeLoading, setActiveLoading] = useState(false);
  const [activeError, setActiveError] = useState("");
  const [history, setHistory] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [historyError, setHistoryError] = useState(false);
  const [result, setResult] = useState(null);

  const reloadHistory = useCallback(async () => {
    setHistoryLoading(true);
    try {
      const response = await workspace.workspaceApi.quizzes.history({ limit: 30, offset: 0 });
      setHistory(response.items || []);
      setHistoryError(false);
    } catch {
      setHistoryError(true);
    } finally {
      setHistoryLoading(false);
    }
  }, [workspace.workspaceApi.quizzes]);

  useEffect(() => { void reloadHistory(); }, [reloadHistory]);

  useEffect(() => {
    let cancelled = false;
    if (!attemptId) {
      setActiveAttempt(null);
      setResult(null);
      setActiveLoading(false);
      setActiveError("");
      return undefined;
    }
    setActiveLoading(true);
    setActiveError("");
    setResult(null);
    workspace.workspaceApi.quizzes.get(attemptId).then(async (attempt) => {
      if (cancelled) return;
      if (attempt.status === "in_progress") {
        setActiveAttempt(attempt);
      } else {
        setActiveAttempt(null);
        const results = await workspace.workspaceApi.quizzes.results(attemptId);
        if (!cancelled) setResult(results);
      }
    }).catch((error) => {
      if (!cancelled) setActiveError(error?.message || "This quiz could not be opened.");
    }).finally(() => { if (!cancelled) setActiveLoading(false); });
    return () => { cancelled = true; };
  }, [attemptId, workspace.workspaceApi.quizzes]);

  const [serverActive, setServerActive] = useState(null);
  const [serverActiveLoading, setServerActiveLoading] = useState(true);
  useEffect(() => {
    let cancelled = false;
    workspace.workspaceApi.quizzes.active().then((attempt) => {
      if (!cancelled) setServerActive(attempt);
    }).catch(() => {
      if (!cancelled) setServerActive(null);
    }).finally(() => { if (!cancelled) setServerActiveLoading(false); });
    return () => { cancelled = true; };
  }, [workspace.workspaceApi.quizzes, attemptId]);

  const openAttempt = (id) => navigate(`/quiz-lab/${encodeURIComponent(id)}`);
  const openHistory = () => { setResult(null); setActiveAttempt(null); navigate("/quiz-lab"); void reloadHistory(); };
  const handleResult = (payload) => { setResult(payload); setActiveAttempt(null); setServerActive(null); void reloadHistory(); };

  return <div className="fresh-workspace fresh-quiz-workspace" data-workspace="quiz-lab">
    <header className="fresh-page-head"><div className="fresh-heading-copy"><span className="fresh-overline">LEARN / ASSESS</span><h1>Quiz Lab</h1><p>A real assessment flow built from the existing AcadBud question bank.</p></div>{(result || activeAttempt) && <div className="fresh-page-actions"><button type="button" className="fresh-quiz-button is-outline" onClick={() => { setResult(null); setActiveAttempt(null); navigate("/quiz-lab"); }}><ArrowLeft size={15} /> Quiz home</button></div>}</header>
    {activeLoading && <section className="fresh-quiz-loading"><LoaderCircle size={18} className="fresh-quiz-spin" /> Restoring your quiz session…</section>}
    {activeError && <section className="fresh-quiz-inline-error" role="alert"><CircleAlert size={17} />{activeError}<button type="button" onClick={() => navigate("/quiz-lab")}>Return to Quiz Lab</button></section>}
    {!activeLoading && !activeError && result && <QuizResults result={result} workspace={workspace} onNewQuiz={() => { setResult(null); navigate("/quiz-lab"); }} onOpenHistory={openHistory} />}
    {!activeLoading && !activeError && activeAttempt && activeAttempt.status === "in_progress" && <QuizTaking key={activeAttempt.id} attempt={activeAttempt} workspace={workspace} onResult={handleResult} onBackToBuilder={() => navigate("/quiz-lab")} />}
    {!activeLoading && !activeError && !result && !activeAttempt && <QuizBuilder workspace={workspace} attempt={serverActiveLoading ? null : serverActive} onResume={openAttempt} history={history} historyLoading={historyLoading || serverActiveLoading} historyError={historyError} onOpenHistory={openAttempt} />}
  </div>;
}
