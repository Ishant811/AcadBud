import QuizHistory from "./QuizHistory.jsx";
import { WorkspaceSelect } from "@/components/ui/WorkspaceControls.jsx";
import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { ArrowLeft, ArrowRight, BookmarkCheck, Check, CircleAlert, Clock3, ClipboardCheck, FileQuestion, ListChecks, LoaderCircle, Play, ShieldCheck, Sparkles } from "lucide-react";

import { QUESTION_COUNTS, DURATIONS } from "./quizPresentation.js";

export default function QuizBuilder({
  workspace,
  attempt,
  onResume,
  history,
  historyLoading,
  historyError,
  onOpenHistory,
}) {
  const { subjects = [], questionBankApi, workspaceApi } = workspace;
  const location = useLocation();
  const [mode, setMode] = useState("quick");
  const [setupStep, setSetupStep] = useState(0);
  const setupFormRef = useRef(null);
  const previousSetupStep = useRef(0);
  useEffect(() => {
    if (previousSetupStep.current === setupStep) return;
    previousSetupStep.current = setupStep;
    const heading = setupFormRef.current?.querySelector(
      ".ab-quiz-step:not([hidden]) h2",
    );
    if (heading) {
      heading.setAttribute("tabindex", "-1");
      heading.focus({ preventScroll: true });
    }
  }, [setupStep]);
  const [subjectId, setSubjectId] = useState("");
  const [topicId, setTopicId] = useState("");
  const [questionCount, setQuestionCount] = useState(() => String(workspace.preferences?.quiz_question_count || 10));
  const [duration, setDuration] = useState(() => workspace.preferences?.quiz_duration_minutes ? String(workspace.preferences.quiz_duration_minutes) : "");
  const preferredCount = workspace.preferences?.quiz_question_count || 10;
  const preferredDuration = workspace.preferences?.quiz_duration_minutes || 0;
  const durationOptions = preferredDuration && !DURATIONS.some((option) => option.value === String(preferredDuration))
    ? [...DURATIONS, { value: String(preferredDuration), label: `${preferredDuration} minutes` }].sort((a, b) => Number(a.value || 0) - Number(b.value || 0))
    : DURATIONS;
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
    const nextCategory = ["pyq", "practice"].includes(params.get("category"))
      ? params.get("category")
      : "";
    const nextSearch = (params.get("search") || "").slice(0, 200);
    const rawYear = params.get("exam_year") || "";
    const nextYear =
      /^\d{4}$/.test(rawYear) &&
      Number(rawYear) >= 1900 &&
      Number(rawYear) <= 2200
        ? rawYear
        : "";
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
      setTopicId((current) =>
        current && !new URLSearchParams(location.search).get("topic_id")
          ? ""
          : current,
      );
      return undefined;
    }
    setSyllabusLoading(true);
    questionBankApi
      .getSubjectSyllabus(subjectId)
      .then((result) => {
        if (!cancelled) setSyllabus(result);
      })
      .catch(() => {
        if (!cancelled) setSyllabus(null);
      })
      .finally(() => {
        if (!cancelled) setSyllabusLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [subjectId, questionBankApi, location.search]);

  useEffect(() => {
    let cancelled = false;
    if (source !== "saved") return undefined;
    setSavedLoading(true);
    setSavedError("");
    workspaceApi.bookmarks
      .list()
      .then((items) => {
        if (cancelled) return;
        setSavedQuestions(items || []);
        const length = (items || []).length;
        if (length > 0)
          setQuestionCount((current) =>
            String(Math.min(Number(current) || 10, length)),
          );
      })
      .catch((err) => {
        if (!cancelled)
          setSavedError(err?.message || "Saved questions could not be loaded.");
      })
      .finally(() => {
        if (!cancelled) setSavedLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [source, workspaceApi]);

  const topics = useMemo(
    () =>
      (syllabus?.units || []).flatMap((unit) =>
        (unit.topics || []).map((topic) => ({
          ...topic,
          unit_title: topic.unit_title || unit.title,
        })),
      ),
    [syllabus],
  );
  const maxQuestionCount = source === "saved" ? savedQuestions.length : 100;
  const countOptions = useMemo(() => {
    const standard = QUESTION_COUNTS.filter(
      (count) => count <= maxQuestionCount,
    );
    if (maxQuestionCount > 0 && maxQuestionCount < 5)
      standard.push(maxQuestionCount);
    if (
      maxQuestionCount > 0 &&
      !standard.includes(Number(questionCount)) &&
      Number(questionCount) <= maxQuestionCount
    )
      standard.push(Number(questionCount));
    return [...new Set(standard)].sort((a, b) => a - b);
  }, [maxQuestionCount, questionCount]);

  function applyPreset(nextMode) {
    setMode(nextMode);
    setError("");
    if (nextMode === "quick") {
      setQuestionCount(String(preferredCount));
      setDuration(preferredDuration ? String(preferredDuration) : "");
      setSource("catalogue");
    }
    if (nextMode === "timed") {
      setQuestionCount("30");
      setDuration("45");
      setSource("catalogue");
    }
    if (nextMode === "topic") {
      setDuration("");
      setSource("catalogue");
    }
    if (nextMode === "mixed") {
      setTopicId("");
      setDuration("");
      setSource("catalogue");
    }
    if (nextMode === "saved") {
      setDuration("");
      setSource("saved");
    }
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
      if (source === "saved" && !savedQuestions.length)
        throw new Error(
          "Save a few questions in Saved questions before building a saved-question quiz.",
        );
      if (mode === "topic" && !topicId)
        throw new Error(
          "Choose a syllabus topic before starting a topic quiz.",
        );
      if (
        examYear &&
        (!/^\d{4}$/.test(examYear) ||
          Number(examYear) < 1900 ||
          Number(examYear) > 2200)
      )
        throw new Error(
          "Enter a valid four-digit exam year between 1900 and 2200.",
        );
      const selectedSaved = savedQuestions
        .map((item) => item.question_id)
        .filter(Boolean);
      for (let index = selectedSaved.length - 1; index > 0; index -= 1) {
        const randomIndex = Math.floor(Math.random() * (index + 1));
        [selectedSaved[index], selectedSaved[randomIndex]] = [
          selectedSaved[randomIndex],
          selectedSaved[index],
        ];
      }
      const savedQuestionPool = selectedSaved.slice(0, 100);
      const payload = {
        mode,
        question_count: Number(questionCount),
        duration_minutes: duration ? Number(duration) : null,
        ...(source === "saved"
          ? { question_ids: savedQuestionPool, mode: "saved" }
          : {}),
        ...(category && source !== "saved" ? { category } : {}),
        ...(searchTerm.trim() && source !== "saved"
          ? { search: searchTerm.trim().slice(0, 200) }
          : {}),
        ...(examYear && source !== "saved"
          ? { exam_year: Number(examYear) }
          : {}),
        ...(subjectId && source !== "saved"
          ? { subject_id: Number(subjectId) }
          : {}),
        ...(topicId && source !== "saved" ? { topic_id: Number(topicId) } : {}),
      };
      const created = await workspaceApi.quizzes.create(payload);
      onResume(created.id);
    } catch (err) {
      setError(
        err?.message ||
          "Quiz could not be created. Try a broader topic or fewer questions.",
      );
    } finally {
      setStarting(false);
    }
  }

  return (
    <div className="ab-quiz-builder">
      {attempt && (
        <section className="fresh-quiz-resume-banner">
          <span className="fresh-quiz-resume-icon">
            <Clock3 size={19} />
          </span>
          <div>
            <strong>Quiz in progress</strong>
            <p>
              {attempt.title} · {attempt.total_questions} questions
              {attempt.deadline_at
                ? " · Timer running on the server"
                : " · Untimed"}
            </p>
          </div>
          <button
            type="button"
            className="fresh-quiz-button is-primary"
            onClick={() => onResume(attempt.id)}
          >
            Resume quiz <ArrowRight size={15} />
          </button>
        </section>
      )}
      <div className="ab-quiz-build-layout">
        <section className="ab-quiz-configuration">
          <nav className="ab-setup-steps" aria-label="Quiz setup steps">
            {["Question source", "Subject & topic", "Length & timing"].map(
              (label, index) => (
                <button
                  type="button"
                  key={label}
                  className={
                    setupStep === index
                      ? "is-current"
                      : setupStep > index
                        ? "is-complete"
                        : ""
                  }
                  aria-current={setupStep === index ? "step" : undefined}
                  onClick={() => setSetupStep(index)}
                >
                  <span>
                    {setupStep > index ? <Check size={15} /> : index + 1}
                  </span>
                  <b>{label}</b>
                  <ArrowRight size={14} />
                </button>
              ),
            )}
          </nav>
          <form
            ref={setupFormRef}
            onSubmit={(event) => {
              if (setupStep < 2) {
                event.preventDefault();
                if (
                  setupStep === 1 &&
                  mode === "topic" &&
                  source !== "saved" &&
                  !topicId
                ) {
                  setError("Choose a syllabus topic before continuing.");
                  return;
                }
                setError("");
                setSetupStep((step) => step + 1);
              } else void startQuiz(event);
            }}
            className="ab-quiz-setup-form"
          >
            <div className="ab-quiz-step" hidden={setupStep !== 0}>
              <div className="ab-panel-heading">
                <span className="ab-panel-number">01</span>
                <div>
                  <h2>Choose your starting point</h2>
                  <p>Use the question bank or return to questions you saved.</p>
                </div>
              </div>
              <fieldset className="fresh-quiz-source-picker">
                <legend>Question source</legend>
                <label className={source === "catalogue" ? "is-selected" : ""}>
                  <input
                    type="radio"
                    name="quiz-source"
                    value="catalogue"
                    checked={source === "catalogue"}
                    onChange={() => {
                      setSource("catalogue");
                      if (mode === "saved") setMode("mixed");
                    }}
                  />
                  <span>
                    <FileQuestion size={17} />
                    <strong>Question bank</strong>
                    <small>Questions available in your syllabus scope</small>
                  </span>
                </label>
                <label className={source === "saved" ? "is-selected" : ""}>
                  <input
                    type="radio"
                    name="quiz-source"
                    value="saved"
                    checked={source === "saved"}
                    onChange={() => {
                      setSource("saved");
                      setMode("saved");
                    }}
                  />
                  <span>
                    <BookmarkCheck size={17} />
                    <strong>Saved questions</strong>
                    <small>
                      {savedLoading
                        ? "Loading your saved questions…"
                        : `${savedQuestions.length} saved question${savedQuestions.length === 1 ? "" : "s"}`}
                    </small>
                  </span>
                </label>
              </fieldset>
              {source === "catalogue" && (
                <>
                  <h3 className="ab-subheading">Practice format</h3>
                  <section
                    className="fresh-quiz-presets"
                    aria-label="Choose a quiz format"
                  >
                    <button
                      type="button"
                      className={`fresh-quiz-preset${mode === "quick" ? " is-selected" : ""}`}
                      aria-pressed={mode === "quick"}
                      onClick={() => applyPreset("quick")}
                    >
                      <span className="fresh-quiz-preset-icon tone-lime">
                        <Play size={17} />
                      </span>
                      <span>
                        <small>QUICK QUIZ</small>
                        <strong>{preferredCount} questions</strong>
                        <em>{preferredDuration ? `${preferredDuration} minutes` : "Untimed"} · one topic or subject</em>
                      </span>
                      <ArrowRight size={15} />
                    </button>
                    <button
                      type="button"
                      className={`fresh-quiz-preset${mode === "timed" ? " is-selected" : ""}`}
                      aria-pressed={mode === "timed"}
                      onClick={() => applyPreset("timed")}
                    >
                      <span className="fresh-quiz-preset-icon tone-coral">
                        <Clock3 size={17} />
                      </span>
                      <span>
                        <small>TIMED TEST</small>
                        <strong>30 questions</strong>
                        <em>45 minutes · exam-style pace</em>
                      </span>
                      <ArrowRight size={15} />
                    </button>
                    <button
                      type="button"
                      className={`fresh-quiz-preset${mode === "topic" ? " is-selected" : ""}`}
                      aria-pressed={mode === "topic"}
                      onClick={() => applyPreset("topic")}
                    >
                      <span className="fresh-quiz-preset-icon tone-blue">
                        <ListChecks size={17} />
                      </span>
                      <span>
                        <small>TOPIC QUIZ</small>
                        <strong>Pick a topic</strong>
                        <em>Focus on one syllabus area</em>
                      </span>
                      <ArrowRight size={15} />
                    </button>
                    <button
                      type="button"
                      className={`fresh-quiz-preset${mode === "mixed" ? " is-selected" : ""}`}
                      aria-pressed={mode === "mixed"}
                      onClick={() => applyPreset("mixed")}
                    >
                      <span className="fresh-quiz-preset-icon tone-lilac">
                        <Sparkles size={17} />
                      </span>
                      <span>
                        <small>MIXED QUIZ</small>
                        <strong>Multiple topics</strong>
                        <em>A wider check of your recall</em>
                      </span>
                      <ArrowRight size={15} />
                    </button>
                  </section>
                </>
              )}
            </div>
            <div className="ab-quiz-step" hidden={setupStep !== 1}>
              <div className="ab-panel-heading">
                <span className="ab-panel-number">02</span>
                <div>
                  <h2>Set your coverage</h2>
                  <p>
                    Narrow the quiz to a subject, topic or particular paper.
                  </p>
                </div>
              </div>
              <div className="fresh-quiz-field-grid">
                <label>
                  <span>
                    Subject <small>(optional)</small>
                  </span>
                  <WorkspaceSelect
                    aria-label="Subject"
                    value={subjectId}
                    disabled={source === "saved"}
                    onChange={(event) => {
                      setSubjectId(event.target.value);
                      setTopicId("");
                    }}
                  >
                    <option value="">All available subjects</option>
                    {subjects.map((subject) => (
                      <option key={subject.id} value={subject.id}>
                        {subject.code ? `${subject.code} · ` : ""}
                        {subject.name}
                      </option>
                    ))}
                  </WorkspaceSelect>
                </label>
                <label>
                  <span>
                    Syllabus topic <small>(optional)</small>
                  </span>
                  <WorkspaceSelect
                    aria-label="Syllabus topic"
                    value={topicId}
                    disabled={source === "saved" || !subjectId}
                    onChange={(event) => {
                      setTopicId(event.target.value);
                      if (event.target.value) setMode("topic");
                      else if (mode === "topic")
                        setMode(subjectId ? "mixed" : "quick");
                    }}
                  >
                    <option value="">All topics in scope</option>
                    {topics.map((topic) => (
                      <option key={topic.id} value={topic.id}>
                        {topic.unit_title ? `${topic.unit_title} · ` : ""}
                        {topic.name}
                      </option>
                    ))}
                  </WorkspaceSelect>
                  {syllabusLoading && (
                    <small className="fresh-quiz-field-help">
                      Loading topic list…
                    </small>
                  )}
                  {subjectId && !syllabusLoading && !topics.length && (
                    <small className="fresh-quiz-field-help">
                      No topic list is available for this subject.
                    </small>
                  )}
                </label>
                <label>
                  <span>Question collection</span>
                  <WorkspaceSelect
                    aria-label="Question collection"
                    value={source === "saved" ? "" : category}
                    disabled={source === "saved"}
                    onChange={(event) => setCategory(event.target.value)}
                  >
                    <option value="">All available questions</option>
                    <option value="pyq">Official PYQs</option>
                    <option value="practice">Practice bank</option>
                  </WorkspaceSelect>
                  <small className="fresh-quiz-field-help">
                    The Question bank collection carries over when launched from
                    that page.
                  </small>
                </label>
                <label>
                  <span>Search question / paper</span>
                  <input
                    value={searchTerm}
                    maxLength={200}
                    disabled={source === "saved"}
                    onChange={(event) => setSearchTerm(event.target.value)}
                    placeholder="Text, paper code, or question no."
                  />
                </label>
                <label>
                  <span>
                    Exam year <small>(optional)</small>
                  </span>
                  <input
                    value={examYear}
                    inputMode="numeric"
                    maxLength={4}
                    disabled={source === "saved"}
                    onChange={(event) =>
                      setExamYear(
                        event.target.value.replace(/[^0-9]/g, "").slice(0, 4),
                      )
                    }
                    placeholder="e.g. 2025"
                  />
                </label>
              </div>
            </div>
            <div className="ab-quiz-step" hidden={setupStep !== 2}>
              <div className="ab-panel-heading">
                <span className="ab-panel-number">03</span>
                <div>
                  <h2>Set the pace</h2>
                  <p>
                    Choose the number of questions and an optional time limit.
                  </p>
                </div>
              </div>
              <div className="fresh-quiz-field-grid">
                {" "}
                <label>
                  <span>Number of questions</span>
                  <WorkspaceSelect
                    aria-label="Number of questions"
                    value={questionCount}
                    onChange={(event) => setQuestionCount(event.target.value)}
                  >
                    {countOptions.map((count) => (
                      <option value={count} key={count}>
                        {count} questions
                      </option>
                    ))}
                  </WorkspaceSelect>
                  {source === "saved" && (
                    <small className="fresh-quiz-field-help">
                      Up to {Math.min(savedQuestions.length, 100)} candidate
                      questions are used for collections larger than 100.
                    </small>
                  )}
                </label>
                <label>
                  <span>Time limit</span>
                  <WorkspaceSelect
                    aria-label="Time limit"
                    value={duration}
                    onChange={(event) => setDuration(event.target.value)}
                  >
                    {durationOptions.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </WorkspaceSelect>
                  <small className="fresh-quiz-field-help">
                    The server deadline continues through refreshes.
                  </small>
                </label>
              </div>
              <div className="ab-quiz-integrity">
                <ShieldCheck size={18} />
                <p>
                  Answers stay hidden until submission. Verified choice answers
                  are scored automatically; written answers are available for
                  review.
                </p>
              </div>
            </div>
            {error && (
              <div className="fresh-quiz-inline-error" role="alert">
                <CircleAlert size={16} />
                {error}
              </div>
            )}
            {savedError && source === "saved" && (
              <div className="fresh-quiz-inline-error" role="alert">
                <CircleAlert size={16} />
                {savedError}
              </div>
            )}
            <div className="ab-setup-actions">
              <span aria-live="polite">Step {setupStep + 1} of 3</span>
              {setupStep > 0 && (
                <button
                  type="button"
                  className="fresh-quiz-button is-outline"
                  onClick={() => setSetupStep((step) => step - 1)}
                >
                  <ArrowLeft size={15} /> Back
                </button>
              )}
              <button
                type="submit"
                className="fresh-quiz-button is-primary"
                disabled={
                  starting ||
                  (setupStep === 2 &&
                    source === "saved" &&
                    (savedLoading || !savedQuestions.length))
                }
              >
                {starting ? (
                  <>
                    <LoaderCircle size={16} className="fresh-quiz-spin" />{" "}
                    Preparing quiz…
                  </>
                ) : setupStep === 2 ? (
                  <>
                    Start quiz <ArrowRight size={16} />
                  </>
                ) : (
                  <>
                    Continue <ArrowRight size={16} />
                  </>
                )}
              </button>
            </div>
          </form>
        </section>
        <aside className="ab-quiz-summary">
          <div className="ab-quiz-ticket-top">
            <ClipboardCheck size={23} />
            <span className="ab-eyebrow">Your quiz</span>
            <h2>
              {mode === "timed"
                ? "Timed practice"
                : mode === "topic"
                  ? "Topic practice"
                  : mode === "saved"
                    ? "Saved questions"
                    : "Practice quiz"}
            </h2>
          </div>
          <dl>
            <div>
              <dt>Source</dt>
              <dd>
                {source === "saved"
                  ? "Saved questions"
                  : category === "pyq"
                    ? "Official PYQs"
                    : category === "practice"
                      ? "Practice bank"
                      : "Question bank"}
              </dd>
            </div>
            <div>
              <dt>Subject</dt>
              <dd>
                {subjects.find((subject) => String(subject.id) === subjectId)
                  ?.name || "All available subjects"}
              </dd>
            </div>
            {topicId && (
              <div>
                <dt>Topic</dt>
                <dd>
                  {topics.find((topic) => String(topic.id) === topicId)?.name ||
                    "Selected topic"}
                </dd>
              </div>
            )}
            <div>
              <dt>Questions</dt>
              <dd>{questionCount}</dd>
            </div>
            <div>
              <dt>Time limit</dt>
              <dd>{duration ? duration + " minutes" : "Untimed"}</dd>
            </div>
          </dl>
          <div className="ab-quiz-ticket-note">
            <ShieldCheck size={16} />
            <p>
              Your answers and progress are saved to your account as you go.
            </p>
          </div>
        </aside>
      </div>
      <QuizHistory
        items={history}
        loading={historyLoading}
        error={historyError}
        onOpen={onOpenHistory}
      />
    </div>
  );
}
