export function AIPage({
  task,
  setTask,
  content,
  setContent,
  result,
  onSubmit,
}) {
  return (
    <div className="ai-layout nook-page-rebuild" data-workspace="ai-study-buddy">
      <section className="ai-hero">
        <div className="ai-orb">✦</div>
        <span className="eyebrow light-eyebrow">YOUR AI STUDY BUDDY</span>
        <h2>
          Understand it.
          <br />
          <span>Then own it.</span>
        </h2>
        <p>
          Use your notes or course material as the source. AcadBud will explain,
          summarize, or make a quick revision quiz.
        </p>
        <div className="ai-privacy">
          ♧ Your content is sent to Gemini for processing. Avoid private or
          sensitive information.
        </div>
      </section>
      <section className="panel ai-form-panel">
        <form onSubmit={onSubmit}>
          <div className="panel-header">
            <div>
              <h2>What are we working on?</h2>
              <p>Be specific for a more useful answer.</p>
            </div>
          </div>
          <div className="ai-task-tabs">
            {[
              ["explain", "Explain a concept", "✳"],
              ["summarize", "Make study notes", "≡"],
              ["make_quiz", "Build a quiz", "◇"],
            ].map(([value, label, icon]) => (
              <button
                type="button"
                key={value}
                className={task === value ? "ai-task active" : "ai-task"}
                onClick={() => setTask(value)}
              >
                <span>{icon}</span>
                <b>{label}</b>
              </button>
            ))}
          </div>
          <label className="field-label">
            Study material
            <textarea
              value={content}
              onChange={(e) => setContent(e.target.value)}
              rows="10"
              maxLength="12000"
              required
              placeholder="Paste a topic, your notes, or a section from your syllabus…"
            />
          </label>
          <div className="textarea-meta">
            <span>
              Use only material you're comfortable sending to the AI provider.
            </span>
            <span>{content.length}/12,000</span>
          </div>
          <button
            className="btn btn-primary full-width"
            disabled={!content.trim()}
          >
            Generate study help <span>→</span>
          </button>
        </form>
        {result && (
          <div className="ai-result">
            <div className="ai-result-header">
              <span className="result-spark">✦</span>
              <div>
                <h3>Your study help</h3>
                <small>
                  {result.model} ·{" "}
                  {result.cached ? "cached response" : "new response"}
                </small>
              </div>
            </div>
            <div className="ai-result-body">
              {typeof result.result === "string" ? (
                <pre>{result.result}</pre>
              ) : (
                <pre>{JSON.stringify(result.result, null, 2)}</pre>
              )}
            </div>
            <button
              className="btn btn-quiet"
              onClick={() =>
                navigator.clipboard?.writeText(
                  typeof result.result === "string"
                    ? result.result
                    : JSON.stringify(result.result, null, 2),
                )
              }
            >
              Copy response
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
