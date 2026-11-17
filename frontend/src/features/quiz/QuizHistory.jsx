import { ArrowRight, FileQuestion, History } from "lucide-react";

import { prettyTime, dateTime } from "./quizPresentation.js";

export default function QuizHistory({ items, loading, error, onOpen }) {
  const scored = items.filter((item) => item.score_percent != null);
  const scoreDelta =
    scored.length >= 2
      ? Number(scored[0].score_percent) - Number(scored[1].score_percent)
      : null;
  return (
    <section
      className="fresh-quiz-history"
      aria-labelledby="fresh-quiz-history-title"
    >
      <div className="fresh-quiz-section-heading">
        <div>
          <span className="fresh-quiz-eyebrow">YOUR RECORD</span>
          <h2 id="fresh-quiz-history-title">Quiz history</h2>
          <p>Completed attempts are saved to your account.</p>
        </div>
        <History size={19} />
      </div>
      {loading ? (
        <div className="fresh-quiz-muted">Loading your results…</div>
      ) : error ? (
        <div className="fresh-quiz-inline-error" role="alert">
          Quiz history is unavailable right now. Retry by revisiting practice quizzes.
        </div>
      ) : items.length ? (
        <>
          {scoreDelta != null && (
            <p className="fresh-quiz-history-trend">
              Most recent scored quiz:{" "}
              <strong>{scored[0].score_percent}%</strong> ·{" "}
              {scoreDelta > 0
                ? `up ${scoreDelta.toFixed(1).replace(/\.0$/, "")} points`
                : scoreDelta < 0
                  ? `down ${Math.abs(scoreDelta).toFixed(1).replace(/\.0$/, "")} points`
                  : "unchanged"}{" "}
              from the previous scored attempt.
            </p>
          )}
          <div className="fresh-quiz-history-list">
            {items.slice(0, 8).map((item) => (
              <button
                type="button"
                className="fresh-quiz-history-row"
                key={item.id}
                onClick={() => onOpen(item.id)}
              >
                <span className="fresh-quiz-history-icon">
                  <FileQuestion size={16} />
                </span>
                <span className="fresh-quiz-history-copy">
                  <strong>{item.title}</strong>
                  <small>
                    {dateTime(item.submitted_at)} · {item.total_questions}{" "}
                    questions ·{" "}
                    {item.elapsed_seconds == null
                      ? "Time unavailable"
                      : prettyTime(item.elapsed_seconds)}
                  </small>
                </span>
                <span className="fresh-quiz-history-score">
                  {item.score_percent == null
                    ? "Review"
                    : `${item.score_percent}%`}
                  <small>
                    {item.correct_count}/{item.gradable_count} gradable
                  </small>
                </span>
                <ArrowRight size={15} />
              </button>
            ))}
          </div>
        </>
      ) : (
        <div className="fresh-quiz-empty-history">
          <span>
            <History size={20} />
          </span>
          <div>
            <strong>Your first result starts here.</strong>
            <p>
              Once you submit a quiz, your score and review will be available
              here.
            </p>
          </div>
        </div>
      )}
    </section>
  );
}
