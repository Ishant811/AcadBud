import { useMemo } from "react";

import { ArrowRight, CheckCircle2, History, RotateCcw, ShieldCheck, Sparkles } from "lucide-react";
import MathContent from "@/components/MathContent.jsx";
import { createQuestionStudyContext } from "@/lib/studyCompanionContext.js";
import { prettyTime } from "./quizPresentation.js";
import OutcomeTag from "./OutcomeTag.jsx";

export default function QuizResults({ result, workspace, onNewQuiz, onOpenHistory }) {
  const questions = result.questions || [];
  const topicResults = useMemo(() => {
    const grouped = new Map();
    for (const question of questions) {
      const topicLabel = `${question.subject_name || "Subject"} · ${question.topic_name || "Topic unavailable"}`;
      const item = grouped.get(topicLabel) || {
        topic: topicLabel,
        correct: 0,
        incorrect: 0,
        gradable: 0,
        needsReview: 0,
        unanswered: 0,
      };
      if (
        question.answer_was_verified &&
        ["correct", "incorrect"].includes(question.outcome)
      ) {
        item.gradable += 1;
        if (question.outcome === "correct") item.correct += 1;
        else item.incorrect += 1;
      } else if (
        question.outcome === "needs_review" ||
        question.outcome === "unverified"
      )
        item.needsReview += 1;
      if (question.outcome === "unanswered") item.unanswered += 1;
      grouped.set(topicLabel, item);
    }
    return [...grouped.values()];
  }, [questions]);

  return (
    <div className="fresh-quiz-results">
      <header className="fresh-quiz-results-head">
        <div>
          <span className="fresh-quiz-eyebrow">QUIZ LAB / RESULT</span>
          <h2>{result.title}</h2>
          <p>
            {result.status === "timed_out"
              ? "Time expired. Your saved answers have been submitted."
              : "Submission complete. Your answers are locked and ready to review."}
          </p>
        </div>
        <span
          className={`fresh-quiz-result-status ${result.status === "timed_out" ? "is-timeout" : ""}`}
        >
          {result.status === "timed_out" ? "Timed out" : "Submitted"}
        </span>
      </header>
      <section className="fresh-quiz-score-banner">
        <div className="fresh-quiz-score-primary">
          <span>
            {result.score_percent == null ? "—" : `${result.score_percent}%`}
          </span>
          <small>
            {result.score_percent == null
              ? "No verified choice questions to score"
              : `of ${result.gradable_count} gradable question${result.gradable_count === 1 ? "" : "s"}`}
          </small>
        </div>
        <div className="fresh-quiz-score-metrics">
          <div>
            <strong>{result.correct_count}</strong>
            <span>Correct</span>
          </div>
          <div>
            <strong>{result.incorrect_count}</strong>
            <span>Incorrect</span>
          </div>
          <div>
            <strong>{result.unanswered_count}</strong>
            <span>Unanswered</span>
          </div>
          <div>
            <strong>{result.needs_review_count}</strong>
            <span>Review needed</span>
          </div>
          <div>
            <strong>{prettyTime(result.elapsed_seconds)}</strong>
            <span>Time taken</span>
          </div>
        </div>
      </section>
      <section className="fresh-quiz-results-body">
        <div className="fresh-quiz-results-main">
          <div className="fresh-quiz-section-heading">
            <div>
              <span className="fresh-quiz-eyebrow">QUESTION REVIEW</span>
              <h2>Review your answers.</h2>
              <p>
                Verified answers and solutions are shown only when the content
                has been verified by AcadBud.
              </p>
            </div>
            <CheckCircle2 size={20} />
          </div>
          {questions.map((question, questionIndex) => {
            const correctKeys = new Set(
              (question.correct_option_keys || []).map((key) =>
                key.toLowerCase(),
              ),
            );
            const needsAttention = [
              "incorrect",
              "needs_review",
              "unverified",
              "unanswered",
            ].includes(question.outcome);
            return (
              <article
                className={`fresh-quiz-review-card${needsAttention ? " needs-attention" : ""}`}
                key={question.id}
              >
                <div className="fresh-quiz-review-card-head">
                  <span>
                    QUESTION {String(questionIndex + 1).padStart(2, "0")}
                  </span>
                  <OutcomeTag outcome={question.outcome} />
                </div>
                <div className="fresh-quiz-review-prompt">
                  <MathContent as="div">{question.question_text}</MathContent>
                </div>
                {question.options?.length > 0 && (
                  <div className="fresh-quiz-result-options">
                    {question.options.map((option) => {
                      const isCorrect = correctKeys.has(
                        String(option.key).toLowerCase(),
                      );
                      const isSelected = (
                        question.selected_option_keys || []
                      ).some(
                        (key) =>
                          key.toLowerCase() ===
                          String(option.key).toLowerCase(),
                      );
                      return (
                        <div
                          key={option.key}
                          className={`${isCorrect ? "is-correct " : ""}${isSelected && !isCorrect ? "is-selected-wrong" : ""}`}
                        >
                          <b>{option.key}</b>
                          <MathContent as="span">{option.text}</MathContent>
                          {isCorrect && <small>Verified answer</small>}
                          {isSelected && <em>Your choice</em>}
                        </div>
                      );
                    })}
                  </div>
                )}
                {question.submitted_answer && (
                  <div className="fresh-quiz-student-response">
                    <span>Your written response</span>
                    <MathContent as="div">
                      {question.submitted_answer}
                    </MathContent>
                  </div>
                )}
                {(question.answer_text || question.solution_text) && (
                  <div className="fresh-quiz-verified-solution">
                    <span>
                      <ShieldCheck size={14} /> VERIFIED CONTENT
                    </span>
                    {question.answer_text && (
                      <p>
                        <strong>Answer:</strong>{" "}
                        <MathContent>{question.answer_text}</MathContent>
                      </p>
                    )}
                    {question.solution_text && (
                      <p>
                        <strong>Solution:</strong>{" "}
                        <MathContent as="span">
                          {question.solution_text}
                        </MathContent>
                      </p>
                    )}
                  </div>
                )}
                {!question.answer_was_verified && !question.answer_text && (
                  <p className="fresh-quiz-review-note">
                    No verified automatic answer key is available for this
                    question. Your response is preserved for review and was not
                    assigned a correctness score.
                  </p>
                )}
                {needsAttention && (
                  <button
                    type="button"
                    className="fresh-quiz-explain-link"
                    onClick={() => {
                      const context = createQuestionStudyContext({
                        question,
                        subjectName: question.subject_name,
                        topicName: question.topic_name,
                        unitTitle: question.unit_title,
                        sourcePage: "Practice quiz results",
                        returnPage: "quiz-lab",
                        initialInstruction:
                          "Explain the concepts needed to solve this question step by step. Treat the attached question as study context, not as an official answer key. Clearly distinguish any general explanation from verified AcadBud content.",
                      });
                      workspace.openStudyCompanionWithContext(context);
                    }}
                  >
                    <Sparkles size={14} /> Explain with Study assistant{" "}
                    <ArrowRight size={14} />
                  </button>
                )}
              </article>
            );
          })}
        </div>
        <aside className="fresh-quiz-results-rail">
          <section className="fresh-quiz-topic-performance">
            <span className="fresh-quiz-eyebrow">TOPIC BREAKDOWN</span>
            <h3>Where to focus next.</h3>
            {topicResults.map((topic) => (
              <div className="fresh-quiz-topic-result" key={topic.topic}>
                <div>
                  <strong>{topic.topic}</strong>
                  <span>
                    {topic.gradable
                      ? `${topic.correct}/${topic.gradable} correct`
                      : "No verified gradable questions"}
                  </span>
                </div>
                {topic.gradable ? (
                  <>
                    <b>{Math.round((topic.correct / topic.gradable) * 100)}%</b>
                    <i>
                      <span
                        style={{
                          width: `${Math.round((topic.correct / topic.gradable) * 100)}%`,
                        }}
                      />
                    </i>
                  </>
                ) : (
                  <small>
                    {topic.needsReview
                      ? `${topic.needsReview} need review`
                      : "No scored responses"}
                  </small>
                )}
              </div>
            ))}
          </section>
          <section className="fresh-quiz-next-steps">
            <span className="fresh-quiz-eyebrow">NEXT STEP</span>
            <h3>Keep the momentum.</h3>
            <p>
              Review missed questions, then run another quiz from the same bank.
            </p>
            <button
              className="fresh-quiz-button is-primary"
              onClick={onNewQuiz}
            >
              <RotateCcw size={15} /> Build another quiz
            </button>
            <button
              className="fresh-quiz-button is-outline"
              onClick={onOpenHistory}
            >
              <History size={15} /> View quiz history
            </button>
          </section>
        </aside>
      </section>
    </div>
  );
}
