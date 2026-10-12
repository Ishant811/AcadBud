import MathContent from "@/components/MathContent.jsx";

export default function QuestionBankList({
  questions,
  search,
  setSearch,
  topicById,
  startEdit,
  deleteQuestion,
  busy,
}) {
  return (
    <div className="question-admin-list">
      <div className="question-admin-search">
        <label className="field-label">
          Search question bank
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search question text or metadata"
          />
        </label>
        <span className="count-pill">Showing up to 100</span>
      </div>
      {questions.length ? (
        questions.map((question) => {
          const topic = topicById.get(String(question.topic_id));
          return (
            <article className="question-admin-item" key={question.id}>
              <div className="question-admin-copy">
                <div className="question-meta">
                  <span className="pill">
                    #{question.id} · {question.exam_year} · {question.exam_type}
                    {question.paper_code ? ` · ${question.paper_code}` : ""}
                  </span>
                  <span className="pill personal">
                    {question.category} ·{" "}
                    {question.question_type || "descriptive"} · {question.marks}{" "}
                    marks
                  </span>
                </div>
                <b>
                  {topic
                    ? `${topic.subjectCode} · ${topic.name}`
                    : `Topic ${question.topic_id}`}
                </b>
                <div className="question-admin-rendered-text">
                  <MathContent as="p">{question.question_text}</MathContent>
                </div>
                {question.options?.map((option) => (
                  <p key={option.key}>
                    <b>{option.key}.</b>{" "}
                    <MathContent>{option.text}</MathContent>
                    {option.is_correct ? " ✓" : ""}
                  </p>
                ))}
                {question.matrix_data && (
                  <div className="question-matrix-wrap">
                    <table className="question-matrix">
                      <tbody>
                        {question.matrix_data.map((row, rowIndex) => (
                          <tr key={rowIndex}>
                            {row.map((cell, colIndex) => (
                              <td key={colIndex}>
                                <MathContent>{cell}</MathContent>
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
                {question.solution_text && (
                  <details>
                    <summary>View solution</summary>
                    <MathContent as="p">{question.solution_text}</MathContent>
                  </details>
                )}
                {question.college && <small>{question.college}</small>}
              </div>
              <div className="button-row">
                <button
                  className="btn btn-quiet"
                  type="button"
                  onClick={() => startEdit(question)}
                  disabled={busy}
                >
                  Edit
                </button>
                <button
                  className="btn btn-danger"
                  type="button"
                  onClick={() => deleteQuestion(question)}
                  disabled={busy}
                >
                  Delete
                </button>
              </div>
            </article>
          );
        })
      ) : (
        <p className="muted">No questions matched this search.</p>
      )}
    </div>
  );
}
