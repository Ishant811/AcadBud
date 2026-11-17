import { WorkspaceDialog } from "@/components/ui/WorkspacePrimitives.jsx";

import { useCallback, useEffect, useRef, useState } from "react";

import { ArrowLeft, ArrowRight, Check, CheckCircle2, CircleAlert, Clock3, Flag, LoaderCircle, RotateCcw, Send } from "lucide-react";
import MathContent from "@/components/MathContent.jsx";

import { prettyTime, answered } from "./quizPresentation.js";

export default function QuizTaking({
  attempt: initialAttempt,
  workspace,
  onResult,
  onBackToBuilder,
}) {
  const [attempt, setAttempt] = useState(initialAttempt);
  const [index, setIndex] = useState(0);
  const [remaining, setRemaining] = useState(null);
  const [confirmSubmit, setConfirmSubmit] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const saveQueue = useRef(Promise.resolve());
  const submitLock = useRef(false);

  useEffect(() => {
    setAttempt(initialAttempt);
    setIndex(0);
  }, [initialAttempt]);

  const current =
    attempt.questions?.[Math.min(index, (attempt.questions?.length || 1) - 1)];
  const pendingCount = (attempt.questions || []).filter(
    (question) => !answered(question),
  ).length;
  const markedCount = (attempt.questions || []).filter(
    (question) => question.marked_for_review,
  ).length;

  const submit = useCallback(
    async (automatic = false) => {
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
        setSaveError(
          error?.message ||
            "The quiz could not be submitted. Your saved answers have not been cleared.",
        );
        if (automatic) setConfirmSubmit(true);
      } finally {
        setSubmitting(false);
        setConfirmSubmit(false);
      }
    },
    [attempt.id, onResult, workspace.workspaceApi.quizzes],
  );

  useEffect(() => {
    if (!attempt.deadline_at || attempt.status !== "in_progress") {
      setRemaining(null);
      return undefined;
    }
    let submittingAtZero = false;
    const tick = () => {
      const value = Math.max(
        0,
        Math.ceil(
          (new Date(attempt.deadline_at).getTime() - Date.now()) / 1000,
        ),
      );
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

  const persist = useCallback(
    (question, patch) => {
      const updated = { ...question, ...patch };
      setAttempt((currentAttempt) => ({
        ...currentAttempt,
        questions: currentAttempt.questions.map((item) =>
          item.id === question.id ? updated : item,
        ),
      }));
      setSaving(true);
      setSaveError("");
      const body = {
        selected_option_keys: updated.selected_option_keys || [],
        submitted_answer: updated.submitted_answer || null,
        marked_for_review: Boolean(updated.marked_for_review),
      };
      const next = saveQueue.current
        .catch(() => undefined)
        .then(() =>
          workspace.workspaceApi.quizzes.updateAnswer(
            attempt.id,
            question.id,
            body,
          ),
        );
      saveQueue.current = next;
      next
        .catch((error) => {
          setSaveError(
            error?.message ||
              "This response could not be saved. Retry before submitting.",
          );
        })
        .finally(() => setSaving(false));
    },
    [attempt.id, workspace.workspaceApi.quizzes],
  );

  const selectOption = (optionKey, multi) => {
    if (!current) return;
    const existing = current.selected_option_keys || [];
    const selected = multi
      ? existing.some((key) => key.toLowerCase() === optionKey.toLowerCase())
        ? existing.filter(
            (key) => key.toLowerCase() !== optionKey.toLowerCase(),
          )
        : [...existing, optionKey]
      : [optionKey];
    persist(current, {
      selected_option_keys: selected,
      submitted_answer: null,
    });
  };

  const clearAnswer = () => {
    if (!current) return;
    persist(current, { selected_option_keys: [], submitted_answer: null });
  };

  const toggleReview = () => {
    if (!current) return;
    persist(current, { marked_for_review: !current.marked_for_review });
  };

  if (!current)
    return (
      <section className="fresh-quiz-setup">
        <p className="fresh-quiz-inline-error">
          This quiz has no available question snapshot. Return to practice quizzes and
          start a new one.
        </p>
        <button className="fresh-quiz-button" onClick={onBackToBuilder}>
          Back to practice quizzes
        </button>
      </section>
    );
  const choiceType = ["single_choice", "multiple_choice"].includes(
    current.question_type,
  );
  const multi = current.question_type === "multiple_choice";
  const selected = new Set(
    (current.selected_option_keys || []).map((key) => key.toLowerCase()),
  );

  return (
    <div className="fresh-quiz-taking">
      <header className="fresh-quiz-taking-head">
        <div>
          <span className="fresh-quiz-eyebrow">
            QUIZ IN PROGRESS / {attempt.mode.toUpperCase()}
          </span>
          <h2>{attempt.title}</h2>
          <p>
            Question {index + 1} of {attempt.total_questions} ·{" "}
            {attempt.questions.filter(answered).length} answered · {markedCount}{" "}
            marked for review
          </p>
        </div>
        <div
          className={`fresh-quiz-timer${remaining !== null && remaining <= 300 ? " is-low" : ""}`}
          aria-live="off"
        >
          <Clock3 size={18} />
          <span>
            <small>TIME LEFT</small>
            <strong>
              {remaining === null ? "Untimed" : prettyTime(remaining)}
            </strong>
          </span>
        </div>
      </header>
      <div className="fresh-quiz-taking-grid">
        <div className="fresh-quiz-question-stage">
          <div className="fresh-quiz-question-meta">
            <span>QUESTION {String(index + 1).padStart(2, "0")}</span>
            <span>{current.marks ?? 0} marks</span>
            <span>{current.topic_name || "Syllabus topic"}</span>
            {current.marked_for_review && (
              <span className="fresh-quiz-review-flag">
                <Flag size={12} /> For review
              </span>
            )}
          </div>
          <article className="fresh-quiz-question-card" key={current.id}>
            <div className="fresh-quiz-question-text">
              <MathContent as="div">{current.question_text}</MathContent>
            </div>
            {current.image_url && (
              <img
                className="fresh-quiz-question-image"
                src={current.image_url}
                alt="Question illustration"
              />
            )}
            {Array.isArray(current.content_blocks) &&
              current.content_blocks.map((block, blockIndex) =>
                block?.text ? (
                  <MathContent
                    as="div"
                    className="fresh-quiz-content-block"
                    key={`${current.id}-block-${blockIndex}`}
                  >
                    {block.text}
                  </MathContent>
                ) : null,
              )}
            {Array.isArray(current.matrix_data) &&
              current.matrix_data.length > 0 && (
                <div className="fresh-quiz-matrix-wrap">
                  <table className="fresh-quiz-matrix">
                    <tbody>
                      {current.matrix_data.map((row, rowIndex) => (
                        <tr key={`${current.id}-row-${rowIndex}`}>
                          {row.map((cell, cellIndex) => (
                            <td key={`${current.id}-${rowIndex}-${cellIndex}`}>
                              <MathContent>{cell}</MathContent>
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            {choiceType ? (
              <fieldset className="fresh-quiz-options">
                <legend>
                  {multi
                    ? "Select every option you believe is correct."
                    : "Select one answer."}
                </legend>
                {(current.options || []).map((option) => {
                  const isSelected = selected.has(
                    String(option.key).toLowerCase(),
                  );
                  return (
                    <label
                      key={option.key}
                      className={`fresh-quiz-option${isSelected ? " is-selected" : ""}`}
                    >
                      <input
                        type={multi ? "checkbox" : "radio"}
                        name={`quiz-answer-${current.id}`}
                        checked={isSelected}
                        onChange={() => selectOption(option.key, multi)}
                      />
                      <span className="fresh-quiz-option-key">
                        {option.key}
                      </span>
                      <span className="fresh-quiz-option-text">
                        <MathContent as="span">{option.text}</MathContent>
                      </span>
                      {isSelected && <Check size={16} />}
                    </label>
                  );
                })}
              </fieldset>
            ) : (
              <label className="fresh-quiz-written-answer">
                <span>Your answer / working</span>
                <textarea
                  rows={7}
                  maxLength={8000}
                  value={current.submitted_answer || ""}
                  placeholder="Write your answer here. Descriptive answers are saved for review and are not automatically graded."
                  onChange={(event) =>
                    persist(current, {
                      submitted_answer: event.target.value,
                      selected_option_keys: [],
                    })
                  }
                />
                <small>
                  Written answers are saved, but only verified choice questions
                  receive automatic scores.
                </small>
              </label>
            )}
          </article>
          {saveError && (
            <div className="fresh-quiz-inline-error" role="alert">
              <CircleAlert size={15} />
              {saveError}
              <button
                type="button"
                onClick={() => {
                  setSaveError("");
                  persist(current, {});
                }}
              >
                Retry save
              </button>
            </div>
          )}
          <div className="fresh-quiz-question-controls">
            <button
              type="button"
              className="fresh-quiz-button is-quiet"
              onClick={clearAnswer}
              disabled={!answered(current)}
            >
              <RotateCcw size={15} /> Clear answer
            </button>
            <button
              type="button"
              className={`fresh-quiz-button${current.marked_for_review ? " is-review" : " is-quiet"}`}
              onClick={toggleReview}
            >
              <Flag size={15} />{" "}
              {current.marked_for_review ? "Unmark review" : "Mark for review"}
            </button>
            <span className="fresh-quiz-save-state">
              {saving ? (
                <>
                  <LoaderCircle size={13} className="fresh-quiz-spin" /> Saving…
                </>
              ) : (
                <>
                  <CheckCircle2 size={13} /> Saved
                </>
              )}
            </span>
            <div className="fresh-quiz-next-controls">
              <button
                type="button"
                className="fresh-quiz-button is-outline"
                onClick={() => setIndex((value) => Math.max(0, value - 1))}
                disabled={index === 0}
              >
                <ArrowLeft size={15} /> Previous
              </button>
              <button
                type="button"
                className="fresh-quiz-button is-primary"
                onClick={() =>
                  setIndex((value) =>
                    Math.min(attempt.total_questions - 1, value + 1),
                  )
                }
                disabled={index >= attempt.total_questions - 1}
              >
                Next <ArrowRight size={15} />
              </button>
            </div>
          </div>
        </div>
        <aside className="fresh-quiz-nav-rail">
          <div className="fresh-quiz-nav-panel">
            <div className="fresh-quiz-nav-heading">
              <div>
                <span className="fresh-quiz-eyebrow">NAVIGATOR</span>
                <h3>All questions</h3>
              </div>
              <span>{attempt.total_questions}</span>
            </div>
            <div className="fresh-quiz-number-grid">
              {attempt.questions.map((question, questionIndex) => (
                <button
                  type="button"
                  key={question.id}
                  className={`${questionIndex === index ? "is-current " : ""}${answered(question) ? "is-answered " : ""}${question.marked_for_review ? "is-marked" : ""}`}
                  onClick={() => setIndex(questionIndex)}
                  aria-current={questionIndex === index ? "step" : undefined}
                  aria-label={`Question ${questionIndex + 1}${answered(question) ? ", answered" : ", unanswered"}${question.marked_for_review ? ", marked for review" : ""}`}
                >
                  {questionIndex + 1}
                  {question.marked_for_review && <i />}
                </button>
              ))}
            </div>
            <div className="fresh-quiz-nav-legend">
              <span>
                <i className="answered" /> Answered
              </span>
              <span>
                <i className="marked" /> Review
              </span>
              <span>
                <i /> Unanswered
              </span>
            </div>
            <div className="fresh-quiz-nav-stats">
              <div>
                <strong>{attempt.questions.filter(answered).length}</strong>
                <span>Answered</span>
              </div>
              <div>
                <strong>{pendingCount}</strong>
                <span>Remaining</span>
              </div>
              <div>
                <strong>{markedCount}</strong>
                <span>Review</span>
              </div>
            </div>
            <button
              type="button"
              className="fresh-quiz-button is-submit"
              onClick={() => setConfirmSubmit(true)}
              disabled={submitting}
            >
              <Send size={15} /> Submit quiz
            </button>
            <p>
              Once submitted, your answers are locked. You can review the
              attempt afterwards.
            </p>
          </div>
        </aside>
      </div>
      <WorkspaceDialog
        open={confirmSubmit}
        onClose={() => setConfirmSubmit(false)}
        title="Submit this quiz?"
        icon={Send}
        busy={submitting}
        description={`You have answered ${attempt.total_questions - pendingCount} of ${attempt.total_questions} questions. ${pendingCount ? pendingCount + " unanswered question(s) will be submitted as blank." : "Every question has a response."} You cannot change answers after submission.`}
      >
        <button
          type="button"
          className="fresh-quiz-button is-outline"
          onClick={() => setConfirmSubmit(false)}
          disabled={submitting}
        >
          <ArrowLeft size={15} /> Keep working
        </button>
        <button
          type="button"
          className="fresh-quiz-button is-primary"
          onClick={() => void submit(false)}
          disabled={submitting}
        >
          {submitting ? (
            <>
              <LoaderCircle size={15} className="fresh-quiz-spin" /> Submitting…
            </>
          ) : (
            <>
              Confirm submission <ArrowRight size={15} />
            </>
          )}
        </button>
      </WorkspaceDialog>
    </div>
  );
}
