import { EmptyState } from "@/components/shared/Primitives.jsx";

export function BookmarksPage({ bookmarks, onRemove }) {
  return (
    <div className="page-stack">
      <div className="page-intro-row">
        <div>
          <span className="eyebrow">SAVED QUESTIONS</span>
          <h2>Your revision shelf.</h2>
          <p>Keep the questions you want to revisit close at hand.</p>
        </div>
      </div>
      <section className="panel">
        {bookmarks.length ? (
          bookmarks.map((b) => (
            <article className="question-card" key={b.id}>
              <div className="question-meta">
                <span className="pill">{b.subject_name}</span>
                <span className="pill personal">
                  {b.exam_year} · {b.exam_type}
                </span>
                <button className="bookmark-button" onClick={() => onRemove(b)}>
                  ♥ Remove
                </button>
              </div>
              <p>{b.question_text}</p>
              <small className="muted">{b.topic_name}</small>
            </article>
          ))
        ) : (
          <EmptyState
            title="Nothing saved yet"
            text="Save questions from Papers to build a personal revision list."
          />
        )}
      </section>
    </div>
  );
}
