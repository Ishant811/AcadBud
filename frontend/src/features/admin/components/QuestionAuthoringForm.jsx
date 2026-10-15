import Select from "@/components/ui/Select.jsx";
import MathContent from "@/components/MathContent.jsx";

export default function QuestionAuthoringForm({
  form,
  selectedTopic,
  topics,
  topicOpen,
  setTopicOpen,
  refreshTopics,
  topicSearch,
  setTopicSearch,
  activeTopicIndex,
  setActiveTopicIndex,
  visibleTopicOptions,
  options,
  setOptions,
  matrixData,
  setForm,
  setImageFile,
  editingId,
  busy,
  isChoice,
  updateField,
  updateOption,
  updateMatrixCell,
  addMatrixRow,
  addMatrixColumn,
  removeMatrixRow,
  removeMatrixColumn,
  submitQuestion,
  resetForm,
}) {
  return (
    <form
      className="admin-invite-form question-authoring-form"
      onSubmit={submitQuestion}
    >
      <h3>{editingId ? `Edit question #${editingId}` : "Create a question"}</h3>
      <p className="question-form-intro">
        Start with the syllabus topic and question. Add paper details or an
        answer key only if you have them.
      </p>
      <div className="form-grid">
        <div className="field-label field-span topic-combobox-field">
          <span>Syllabus topic</span>
          <div className={`topic-combobox${topicOpen ? " is-open" : ""}`}>
            <input
              type="search"
              role="combobox"
              aria-label="Search syllabus topics"
              aria-autocomplete="list"
              aria-expanded={topicOpen}
              aria-controls="question-topic-options"
              aria-activedescendant={
                topicOpen && visibleTopicOptions.shown[activeTopicIndex]
                  ? `question-topic-option-${visibleTopicOptions.shown[activeTopicIndex].id}`
                  : undefined
              }
              autoComplete="off"
              placeholder="Search by topic, subject, unit or code…"
              value={
                topicOpen
                  ? topicSearch
                  : selectedTopic
                    ? `${selectedTopic.subjectCode} · ${selectedTopic.name}`
                    : topicSearch
              }
              onFocus={() => {
                setTopicSearch("");
                setTopicOpen(true);
                setActiveTopicIndex(0);
                // Refresh when the picker opens so topics added in Curriculum
                // Manager are available without a full-page reload.
                refreshTopics?.();
              }}
              onChange={(event) => {
                const value = event.target.value;
                setTopicSearch(value);
                setTopicOpen(true);
                setActiveTopicIndex(0);
                setForm((current) => ({ ...current, topic_id: "" }));
              }}
              onBlur={() => window.setTimeout(() => setTopicOpen(false), 120)}
              onKeyDown={(event) => {
                if (event.key === "ArrowDown") {
                  event.preventDefault();
                  setTopicOpen(true);
                  setActiveTopicIndex((index) =>
                    Math.min(index + 1, visibleTopicOptions.shown.length - 1),
                  );
                } else if (event.key === "ArrowUp") {
                  event.preventDefault();
                  setActiveTopicIndex((index) => Math.max(index - 1, 0));
                } else if (
                  event.key === "Enter" &&
                  topicOpen &&
                  visibleTopicOptions.shown[activeTopicIndex]
                ) {
                  event.preventDefault();
                  const topic = visibleTopicOptions.shown[activeTopicIndex];
                  setForm((current) => ({
                    ...current,
                    topic_id: String(topic.id),
                  }));
                  setTopicSearch("");
                  setTopicOpen(false);
                } else if (event.key === "Escape") {
                  setTopicOpen(false);
                  setTopicSearch("");
                }
              }}
              required={!form.topic_id}
            />
            {topicOpen && (
              <div
                className="topic-combobox-options"
                id="question-topic-options"
                role="listbox"
                aria-label="Syllabus topics"
              >
                {visibleTopicOptions.shown.length ? (
                  visibleTopicOptions.shown.map((topic, index) => (
                    <button
                      type="button"
                      role="option"
                      id={`question-topic-option-${topic.id}`}
                      aria-selected={String(topic.id) === String(form.topic_id)}
                      className={index === activeTopicIndex ? "active" : ""}
                      key={topic.id}
                      onMouseDown={(event) => event.preventDefault()}
                      onMouseEnter={() => setActiveTopicIndex(index)}
                      onClick={() => {
                        setForm((current) => ({
                          ...current,
                          topic_id: String(topic.id),
                        }));
                        setTopicSearch("");
                        setTopicOpen(false);
                      }}
                    >
                      <b>{topic.name}</b>
                      <span>
                        {topic.subjectCode} · {topic.unit}
                        {topic.code ? ` · ${topic.code}` : ""}
                      </span>
                    </button>
                  ))
                ) : (
                  <p className="topic-combobox-empty">
                    No topics found. Try a different name or code.
                  </p>
                )}
                {visibleTopicOptions.matches.length > 60 && (
                  <small className="topic-combobox-limit">
                    Showing 60 matches. Type to narrow the list.
                  </small>
                )}
              </div>
            )}
          </div>
          {selectedTopic && !topicOpen && (
            <small className="topic-combobox-selected">
              Selected: {selectedTopic.subjectName} · {selectedTopic.unit}
            </small>
          )}
        </div>
        <label className="field-label">
          Category
          <Select name="category" value={form.category} onChange={updateField}>
            <option value="pyq">Official university PYQ</option>
            <option value="practice">College practice question</option>
          </Select>
        </label>
      </div>
      <fieldset className="question-type-picker">
        <legend>Question format</legend>
        <div>
          {[
            ["descriptive", "Written", "Long answer"],
            ["single_choice", "MCQ", "One correct answer"],
            ["multiple_choice", "Multi-select", "More than one correct"],
            ["numerical", "Numerical", "Number or value"],
            ["matrix", "Matrix", "Table or matching"],
          ].map(([value, title, description]) => (
            <label
              className={`question-type-option${form.question_type === value ? " selected" : ""}`}
              key={value}
            >
              <input
                type="radio"
                name="question_type"
                value={value}
                checked={form.question_type === value}
                onChange={updateField}
              />
              <span>
                <b>{title}</b>
                <small>{description}</small>
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <details className="question-form-disclosure">
        <summary>
          Paper details <span>Year, exam, marks and numbering</span>
        </summary>
        <div className="form-grid">
          <label className="field-label">
            Exam type
            <Select
              name="exam_type"
              value={form.exam_type}
              onChange={updateField}
            >
              <option value="end-sem">End semester</option>
              <option value="mid-sem">Mid semester</option>
              <option value="quiz">Quiz</option>
              <option value="class-test">Class test</option>
            </Select>
          </label>
          <label className="field-label">
            Exam year
            <input
              name="exam_year"
              type="number"
              min="1990"
              max="2100"
              value={form.exam_year}
              onChange={updateField}
              required
            />
          </label>
          <label className="field-label">
            Paper / set code <span className="optional-label">Optional</span>
            <input
              name="paper_code"
              maxLength="80"
              value={form.paper_code}
              onChange={updateField}
              placeholder="e.g. Set A, Paper code"
            />
          </label>
          <label className="field-label">
            Question number
            <input
              name="question_no"
              maxLength="10"
              value={form.question_no}
              onChange={updateField}
              required
            />
          </label>
          <label className="field-label">
            Marks
            <input
              name="marks"
              type="number"
              min="0"
              max="100"
              value={form.marks}
              onChange={updateField}
              required
            />
          </label>
          {form.category === "practice" && (
            <label className="field-label">
              College
              <input
                name="college"
                maxLength="100"
                value={form.college}
                onChange={updateField}
                required
              />
            </label>
          )}
        </div>
      </details>
      <label className="field-label">
        Question text
        <textarea
          name="question_text"
          rows="7"
          maxLength="50000"
          value={form.question_text}
          onChange={updateField}
          required
          placeholder="Write the complete question. Use $...$ for inline maths and $$...$$ for displayed equations."
        />
        <span className="form-hint">
          Long text and line breaks are preserved. LaTeX delimiters are stored
          as entered; matrix/table content can also be entered in the structured
          editor below.
        </span>
      </label>
      <details className="question-form-disclosure question-preview-disclosure">
        <summary>Preview formatted question</summary>
        <div className="matrix-live-preview">
          <MathContent as="div" className="question-text-content">
            {form.question_text ||
              "Your question text and formatted maths will appear here."}
          </MathContent>
        </div>
      </details>
      {isChoice && (
        <details
          className="question-form-disclosure question-special-editor"
          open
        >
          <summary>
            Answer options <span>Required for multiple choice</span>
          </summary>
          <p className="form-hint">
            Enter at least two options and mark the correct answer(s).
          </p>
          {options.map((option, index) => (
            <div className="mcq-option-row" key={index}>
              <label className="mcq-option-key">
                <span className="sr-only">Option key</span>
                <input
                  maxLength="8"
                  value={option.key}
                  onChange={(e) => updateOption(index, "key", e.target.value)}
                  required
                />
              </label>
              <label className="mcq-option-answer">
                <span className="sr-only">Option {option.key} text</span>
                <textarea
                  rows="1"
                  maxLength="5000"
                  value={option.text}
                  onChange={(e) => updateOption(index, "text", e.target.value)}
                  required
                  placeholder="Write this answer option…"
                />
              </label>
              <label
                className={`mcq-correct-toggle${option.is_correct ? " selected" : ""}`}
              >
                <input
                  type="checkbox"
                  checked={option.is_correct}
                  onChange={(e) =>
                    updateOption(index, "is_correct", e.target.checked)
                  }
                />
                <span>{option.is_correct ? "Correct" : "Mark correct"}</span>
              </label>
              <button
                className="mcq-remove-option"
                type="button"
                onClick={() =>
                  setOptions((current) =>
                    current.length > 2
                      ? current.filter((_, i) => i !== index)
                      : current,
                  )
                }
                disabled={options.length <= 2}
                aria-label={`Remove option ${option.key}`}
                title="Remove option"
              >
                ×
              </button>
            </div>
          ))}
          <button
            className="btn btn-quiet"
            type="button"
            onClick={() =>
              setOptions((current) => [
                ...current,
                {
                  key: String.fromCharCode(65 + current.length),
                  text: "",
                  is_correct: false,
                },
              ])
            }
            disabled={options.length >= 12}
          >
            Add option
          </button>
        </details>
      )}
      {form.question_type === "matrix" && (
        <details
          className="question-form-disclosure question-special-editor"
          open
        >
          <summary>Matrix / table editor</summary>
          <p className="form-hint">
            Fill each cell. This structured table is saved with the question and
            displayed to students. Use the question text to explain what the
            matrix represents.
          </p>
          <div style={{ overflowX: "auto" }}>
            <table className="matrix-authoring-table">
              <tbody>
                {matrixData.map((row, rowIndex) => (
                  <tr key={rowIndex}>
                    {row.map((cell, colIndex) => (
                      <td key={colIndex}>
                        <input
                          aria-label={`Row ${rowIndex + 1}, column ${colIndex + 1}`}
                          value={cell}
                          onChange={(e) =>
                            updateMatrixCell(rowIndex, colIndex, e.target.value)
                          }
                        />
                      </td>
                    ))}
                    <td>
                      <button
                        type="button"
                        className="btn btn-quiet"
                        onClick={() => removeMatrixRow(rowIndex)}
                        disabled={matrixData.length <= 1}
                      >
                        Remove row
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="matrix-live-preview">
            <b>Student preview</b>
            <div className="question-matrix-wrap">
              <table className="question-matrix">
                <tbody>
                  {matrixData.map((row, rowIndex) => (
                    <tr key={rowIndex}>
                      {row.map((cell, colIndex) => (
                        <td key={colIndex}>
                          <MathContent>{cell || " "}</MathContent>
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          <div className="button-row">
            <button
              type="button"
              className="btn btn-quiet"
              onClick={addMatrixRow}
              disabled={matrixData.length >= 30}
            >
              Add row
            </button>
            <button
              type="button"
              className="btn btn-quiet"
              onClick={addMatrixColumn}
              disabled={(matrixData[0]?.length || 0) >= 20}
            >
              Add column
            </button>
            {matrixData[0]?.length > 1 && (
              <button
                type="button"
                className="btn btn-quiet"
                onClick={() => removeMatrixColumn(matrixData[0].length - 1)}
              >
                Remove last column
              </button>
            )}
          </div>
        </details>
      )}
      <details className="question-form-disclosure">
        <summary>
          Answer key and solution <span>Optional</span>
        </summary>
        <div className="question-form-extra-fields">
          <label className="field-label">
            Expected answer <span className="optional-label">Optional</span>
            <textarea
              name="answer_text"
              rows="3"
              maxLength="50000"
              value={form.answer_text}
              onChange={updateField}
              placeholder="Answer text, value, or marking-key notes"
            />
          </label>
          <label className="field-label">
            Solution / explanation{" "}
            <span className="optional-label">Optional</span>
            <textarea
              name="solution_text"
              rows="5"
              maxLength="50000"
              value={form.solution_text}
              onChange={updateField}
              placeholder="Worked solution, explanation, or marking scheme"
            />
          </label>
        </div>
      </details>
      <details className="question-form-disclosure">
        <summary>
          Diagram or existing image <span>Optional</span>
        </summary>
        <div className="form-grid">
          <label className="field-label field-span">
            Question diagram / image (optional)
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={(e) => setImageFile(e.target.files?.[0] || null)}
            />
            <span className="form-hint">PNG, JPEG or WebP, up to 5 MB.</span>
          </label>
          <label className="field-label field-span">
            Existing uploaded image filename (optional)
            <input
              name="image"
              value={form.image}
              onChange={updateField}
              placeholder="Keep an existing image or leave blank"
            />
          </label>
        </div>
      </details>
      <div className="button-row">
        <button className="btn btn-primary" disabled={busy || !topics.length}>
          {busy ? "Saving…" : editingId ? "Save changes" : "Create question"}
        </button>
        {editingId && (
          <button
            type="button"
            className="btn btn-quiet"
            onClick={resetForm}
            disabled={busy}
          >
            Cancel edit
          </button>
        )}
      </div>
    </form>
  );
}
