import { WorkspaceSelect } from "@/components/ui/WorkspaceControls.jsx";
import { Check, X } from "lucide-react";

import { QBField, QBButton } from "@/features/question-bank/QuestionBankUI.jsx";

import FreshQuestionPreview from "@/features/question-bank/QuestionPreview.jsx";

export default function QuestionEditor({
  editorRef,
  editingId,
  resetEditor,
  setShowEditor,
  submitQuestion,
  topicPickerOpen,
  visibleTopics,
  activeTopicIndex,
  topicSearch,
  setTopicPickerOpen,
  setActiveTopicIndex,
  setTopicSearch,
  setForm,
  chooseTopic,
  topicLoading,
  topicError,
  loadTopics,
  form,
  matchingTopics,
  topics,
  selectedTopic,
  setImageFile,
  isChoice,
  options,
  setOption,
  matrixText,
  setMatrixText,
  imagePreviewSrc,
  busy,
}) {
return <section ref={editorRef} id="question-editor" tabIndex={-1} aria-labelledby="question-editor-title" className="fresh-surface fresh-question-editor"><div className="fresh-section-title"><div><span className="fresh-overline">{editingId ? `EDIT / QUESTION ${editingId}` : "NEW RECORD"}</span><h2 id="question-editor-title">{editingId ? "Edit question" : "Author a question"}</h2><p>Choose a syllabus topic, write the question and review the student preview.</p></div><button className="fresh-action fresh-action-quiet" onClick={() => { resetEditor(); setShowEditor(false); }}><X size={15} /> Close</button></div><form className="fresh-admin-form fresh-question-editor-form" onSubmit={submitQuestion}>
      <div className="fresh-question-topic-row">
        <QBField className="fresh-question-topic-search" label="Find canonical topic">
          <div className="fresh-topic-picker">
            <input
              data-editor-initial-focus="topic"
              type="search"
              role="combobox"
              aria-label="Search canonical topics"
              aria-autocomplete="list"
              aria-expanded={topicPickerOpen}
              aria-controls="fresh-question-topic-results"
              aria-activedescendant={topicPickerOpen && visibleTopics[activeTopicIndex] ? `fresh-question-topic-option-${visibleTopics[activeTopicIndex].id}` : undefined}
              autoComplete="off"
              value={topicSearch}
              placeholder="Search subject, unit, topic or code"
              onFocus={() => { setTopicPickerOpen(true); setActiveTopicIndex(0); }}
              onChange={(event) => {
                setTopicSearch(event.target.value);
                setTopicPickerOpen(true);
                setActiveTopicIndex(0);
                setForm((current) => ({ ...current, topic_id: "" }));
              }}
              onBlur={() => window.setTimeout(() => setTopicPickerOpen(false), 120)}
              onKeyDown={(event) => {
                if (event.key === "ArrowDown") {
                  event.preventDefault();
                  setTopicPickerOpen(true);
                  setActiveTopicIndex((index) => Math.min(index + 1, Math.max(visibleTopics.length - 1, 0)));
                } else if (event.key === "ArrowUp") {
                  event.preventDefault();
                  setActiveTopicIndex((index) => Math.max(index - 1, 0));
                } else if (event.key === "Enter" && topicPickerOpen) {
                  event.preventDefault();
                  chooseTopic(visibleTopics[activeTopicIndex]);
                } else if (event.key === "Escape") {
                  setTopicPickerOpen(false);
                }
              }}
            />
            {topicPickerOpen && (
              <div className="fresh-topic-picker-results" id="fresh-question-topic-results" role="listbox" aria-label="Matching canonical topics">
                {topicLoading ? (
                  <p className="fresh-topic-picker-message" role="status">Loading canonical topics…</p>
                ) : topicError ? (
                  <div className="fresh-topic-picker-message is-error" role="alert">
                    <span>Topic search is unavailable until the catalogue refresh succeeds.</span>
                    <button type="button" className="fresh-action fresh-action-outline" onMouseDown={(event) => event.preventDefault()} onClick={() => void loadTopics().catch(() => {})} disabled={topicLoading}>Retry topics</button>
                  </div>
                ) : visibleTopics.length ? (
                  <>
                    {visibleTopics.map((topic, index) => (
                      <button
                        type="button"
                        role="option"
                        id={`fresh-question-topic-option-${topic.id}`}
                        aria-selected={String(topic.id) === String(form.topic_id)}
                        className={index === activeTopicIndex ? "is-active" : ""}
                        key={topic.id}
                        onMouseDown={(event) => event.preventDefault()}
                        onMouseEnter={() => setActiveTopicIndex(index)}
                        onClick={() => chooseTopic(topic)}
                      >
                        <b>{topic.name}</b>
                        <small>{topic.subjectCode} · Unit {topic.unitNumber ?? topic.unit ?? "—"} · {topic.code || "No topic code"} · {topic.subjectName}</small>
                      </button>
                    ))}
                    {matchingTopics.length > visibleTopics.length && <p className="fresh-topic-picker-message">Showing the first {visibleTopics.length} matches. Refine your search to narrow the list.</p>}
                  </>
                ) : (
                  <p className="fresh-topic-picker-message">{topics.length ? "No matching topics. Try a topic name, subject, unit or code." : "No canonical topics are available yet. Create topics in Curriculum first."}</p>
                )}
              </div>
            )}
          </div>
        </QBField>
        <div className="fresh-question-topic-selection" aria-live="polite">
          <span className="fresh-overline">SELECTED TOPIC</span>
          {selectedTopic ? (
            <><b>{selectedTopic.subjectCode} · {selectedTopic.name}</b><small>{selectedTopic.subjectName} · Unit {selectedTopic.unitNumber ?? selectedTopic.unit}</small></>
          ) : (
            <p>{topicLoading ? "Loading topic catalogue…" : topicError ? "Selection cannot be confirmed until topic data refreshes." : "Choose a canonical topic from the search results."}</p>
          )}
        </div>
      </div>
      <div className="fresh-question-primary-grid"><section className="fresh-question-prompt-panel"><div className="fresh-question-form-heading"><span className="fresh-question-step">01</span><div><h3>Question prompt</h3><p>Keep the wording faithful to the source paper.</p></div></div><QBField label="Question text" hint="MathJax preview supports inline $…$ or \(…\) and display $$…$$ or \[…\]. Keep the original wording and delimiters from the source paper."><textarea data-editor-initial-focus="question" name="question_text" value={form.question_text} onChange={(e) => setForm((s) => ({ ...s, question_text: e.target.value }))} required rows={7} maxLength={24000} placeholder="Enter the complete question, including any LaTeX delimiters…" /></QBField></section><section className="fresh-question-properties-panel"><div className="fresh-question-form-heading"><span className="fresh-question-step">02</span><div><h3>Classification</h3><p>Tell AcadBud how this question should be handled.</p></div></div><div className="fresh-form-stack"><QBField label="Category"><WorkspaceSelect aria-label="Category" value={form.category} onChange={(e) => setForm((s) => ({ ...s, category: e.target.value, college: e.target.value === "pyq" ? "" : s.college }))} required><option value="" disabled>Select question category</option><option value="pyq">Official PYQ</option><option value="practice">Practice</option></WorkspaceSelect></QBField>{form.category === "practice" && <QBField label="College"><input value={form.college} onChange={(e) => setForm((s) => ({ ...s, college: e.target.value }))} required /></QBField>}<QBField label="Question type"><WorkspaceSelect aria-label="Question type" value={form.question_type} onChange={(e) => setForm((s) => ({ ...s, question_type: e.target.value }))}><option value="descriptive">Descriptive</option><option value="single_choice">Single choice</option><option value="multiple_choice">Multiple choice</option><option value="matrix">Matrix</option></WorkspaceSelect></QBField><QBField label="Figure (optional)"><input type="file" accept="image/*" onChange={(e) => setImageFile(e.target.files?.[0] || null)} /><small>Image is uploaded separately and then attached to the question.</small></QBField></div></section></div>
      <section className="fresh-question-metadata-panel"><div className="fresh-question-form-heading"><span className="fresh-question-step">03</span><div><h3>Exam details & provenance</h3><p>Use only verified paper information. Leave nothing inferred.</p></div></div><div className="fresh-admin-form five-col"><QBField label="Exam year"><input type="number" min="1990" max="2100" value={form.exam_year} onChange={(e) => setForm((s) => ({ ...s, exam_year: e.target.value }))} required /></QBField><QBField label="Exam type"><WorkspaceSelect aria-label="Exam type" value={form.exam_type} onChange={(e) => setForm((s) => ({ ...s, exam_type: e.target.value }))} required><option value="" disabled>Select verified type</option><option value="end-sem">End-sem</option><option value="mid-sem">Mid-sem</option><option value="quiz">Quiz</option><option value="class-test">Class test</option></WorkspaceSelect></QBField><QBField label="Question number"><input value={form.question_no} onChange={(e) => setForm((s) => ({ ...s, question_no: e.target.value }))} required /></QBField><QBField label="Marks"><input type="number" min="0" max="100" value={form.marks} onChange={(e) => setForm((s) => ({ ...s, marks: e.target.value }))} required /></QBField><QBField label="Paper code"><input value={form.paper_code} onChange={(e) => setForm((s) => ({ ...s, paper_code: e.target.value }))} /></QBField></div></section>
      {isChoice && <div className="fresh-option-editor"><div className="fresh-section-title"><div><h3>Answer options</h3><p>Mark the correct option(s) in the structured question data.</p></div></div>{options.map((option, i) => <div className="fresh-option-row" key={option.key}><b>{option.key}</b><input value={option.text} onChange={(e) => setOption(i, "text", e.target.value)} required aria-label={`Option ${option.key} text`} /><label><input type="checkbox" checked={Boolean(option.is_correct)} onChange={(e) => setOption(i, "is_correct", e.target.checked)} /> Correct</label></div>)}</div>}
      {form.question_type === "matrix" && <QBField label="Matrix data (JSON array of rows)"><textarea rows={5} value={matrixText} onChange={(e) => setMatrixText(e.target.value)} required /><small>Example: [["A", "B"], ["1", "2"]]. Invalid JSON is rejected before saving.</small></QBField>}
      <section className="fresh-question-answer-panel"><div className="fresh-question-form-heading"><span className="fresh-question-step">04</span><div><h3>Answer & solution</h3><p>These stay drafts until an authorized reviewer verifies them.</p></div></div><div className="fresh-admin-form two-col fresh-question-answer-grid"><QBField label="Answer text (draft until verified)"><textarea rows={4} value={form.answer_text} onChange={(e) => setForm((s) => ({ ...s, answer_text: e.target.value }))} /></QBField><QBField label="Solution text (draft until verified)"><textarea rows={4} value={form.solution_text} onChange={(e) => setForm((s) => ({ ...s, solution_text: e.target.value }))} /></QBField></div></section><FreshQuestionPreview form={form} options={options} matrixText={matrixText} selectedTopic={selectedTopic} imageSrc={imagePreviewSrc} /><div className="fresh-form-actions"><button className="fresh-action fresh-action-solid" type="submit" disabled={busy || topicLoading || Boolean(topicError) || !form.topic_id || !form.question_text.trim()}>{busy ? "Saving…" : <><Check size={15} /> {editingId ? "Save changes" : "Create question"}</>}</button><QBButton type="button" onClick={() => { resetEditor(); setShowEditor(false); }}>Cancel</QBButton></div>
    </form></section>;
}
