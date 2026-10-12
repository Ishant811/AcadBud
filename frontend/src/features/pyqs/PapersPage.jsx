import Select from "@/components/ui/Select.jsx";
import { useMemo, useState } from "react";
import MathContent from "@/components/MathContent.jsx";
import { EmptyState } from "@/components/shared/Primitives.jsx";
import { API } from "@/lib/config.js";

export function PapersPage({
  subjects,
  selectedSubjectId,
  setSelectedSubjectId,
  syllabus,
  frequency,
  topicRows,
  selectedTopicId,
  setSelectedTopicId,
  category,
  setCategory,
  questions,
  bookmarks,
  onBookmark,
  practiceColleges,
  selectedPracticeCollege,
  setSelectedPracticeCollege,
}) {
  const [questionSearch, setQuestionSearch] = useState("");
  const [yearFilter, setYearFilter] = useState("all");
  const topic = topicRows.find((item) => String(item.id) === String(selectedTopicId));
  const topicFrequency = frequency?.topics?.find(
    (item) => String(item.topic_id) === String(selectedTopicId),
  );
  const years = useMemo(
    () => [...new Set(questions.map((question) => String(question.exam_year)))].sort((a, b) => b.localeCompare(a)),
    [questions],
  );
  const visibleQuestions = useMemo(() => {
    const query = questionSearch.trim().toLocaleLowerCase();
    return questions.filter((question) => {
      const matchesYear = yearFilter === "all" || String(question.exam_year) === yearFilter;
      const haystack = `${question.question_text || ""} ${question.exam_year || ""} ${question.exam_type || ""} ${question.paper_code || ""} ${question.question_no || ""}`.toLocaleLowerCase();
      return matchesYear && (!query || haystack.includes(query));
    });
  }, [questions, questionSearch, yearFilter]);

  return (
    <div className="page-stack pyq-page">
      <header className="pyq-page-heading">
        <div>
          <span className="eyebrow">PRACTICE & REVISION</span>
          <h2>Past questions, organized.</h2>
          <p>Choose a subject and topic, then work through the questions at your pace.</p>
        </div>
        <div className="segmented-control pyq-category-switch" role="group" aria-label="Question collection">
          <button type="button" className={category === "pyq" ? "active" : ""} onClick={() => setCategory("pyq")} aria-pressed={category === "pyq"}>Official PYQs</button>
          <button type="button" className={category === "practice" ? "active" : ""} onClick={() => setCategory("practice")} aria-pressed={category === "practice"}>Practice</button>
        </div>
      </header>

      <section className="pyq-picker panel" aria-label="Choose subject and topic">
        <label className="pyq-picker-field">
          <span>Subject</span>
          <Select value={selectedSubjectId || ""} onChange={(event) => {
            setSelectedSubjectId(event.target.value);
            setSelectedTopicId("");
            setQuestionSearch("");
            setYearFilter("all");
          }}>
            <option value="">Choose a subject</option>
            {subjects.map((subject) => <option key={subject.id} value={subject.id}>{subject.code} · {subject.name}</option>)}
          </Select>
        </label>
        <label className="pyq-picker-field">
          <span>Topic</span>
          <Select value={selectedTopicId || ""} onChange={(event) => setSelectedTopicId(event.target.value)} disabled={!syllabus?.units?.length}>
            <option value="">{syllabus?.units?.length ? "Choose a topic" : "Choose a subject first"}</option>
            {(syllabus?.units || []).map((unit) => (
              <optgroup key={unit.id} label={`Unit ${unit.number} · ${unit.title}`}>
                {(unit.topics || []).map((item) => <option key={item.id} value={item.id}>{item.code} · {item.name}</option>)}
              </optgroup>
            ))}
          </Select>
        </label>
      </section>

      {topic ? (
        <>
          <section className="pyq-topic-heading">
            <div className="pyq-topic-title">
              <span className="syllabus-detail-eyebrow">{topic.code || "SELECTED TOPIC"}</span>
              <h3>{topic.name}</h3>
              <p>{topic.unit_title || syllabus?.units?.find((unit) => unit.topics?.some((item) => String(item.id) === String(topic.id)))?.title || syllabus?.name || "Syllabus topic"}</p>
            </div>
            <div className="pyq-topic-stat"><b>{topicFrequency?.papers_with_topic ?? visibleQuestions.length}</b><span>papers with this topic</span></div>
          </section>

          <section className="pyq-question-panel panel" aria-label="Questions">
            <div className="pyq-question-toolbar">
              <label className="pyq-search-field">
                <span>Search this topic</span>
                <input type="search" value={questionSearch} onChange={(event) => setQuestionSearch(event.target.value)} placeholder="Search question text, paper or year" />
              </label>
              <label className="pyq-year-field">
                <span>Year</span>
                <Select value={yearFilter} onChange={(event) => setYearFilter(event.target.value)}>
                  <option value="all">All years</option>
                  {years.map((year) => <option value={year} key={year}>{year}</option>)}
                </Select>
              </label>
              {category === "practice" && practiceColleges.length > 0 && (
                <label className="pyq-year-field">
                  <span>College</span>
                  <Select value={selectedPracticeCollege} onChange={(event) => setSelectedPracticeCollege(event.target.value)}>
                    <option value="">All colleges</option>
                    {practiceColleges.map((college) => <option value={college} key={college}>{college}</option>)}
                  </Select>
                </label>
              )}
              <span className="pyq-results-count" aria-live="polite">{visibleQuestions.length} {visibleQuestions.length === 1 ? "question" : "questions"}</span>
            </div>

            {visibleQuestions.length ? (
              <div className="pyq-question-list">
                {visibleQuestions.map((question) => {
                  const isBookmarked = bookmarks.some((bookmark) => String(bookmark.question_id) === String(question.id));
                  return (
                    <article className="pyq-question-card" key={question.id}>
                      <div className="pyq-question-meta">
                        <span className="pyq-paper-label">{question.exam_year} · {question.exam_type}{question.paper_code ? ` · ${question.paper_code}` : ""}</span>
                        <span className="pyq-mark-label">{question.question_type || "descriptive"} · {question.marks} marks</span>
                        <span className="pyq-question-number">Q. {question.question_no}</span>
                        <button type="button" className={`pyq-save-button${isBookmarked ? " saved" : ""}`} onClick={() => onBookmark(question)} aria-pressed={isBookmarked} aria-label={isBookmarked ? "Remove bookmark" : "Bookmark question"}>{isBookmarked ? "♥ Saved" : "♡ Save"}</button>
                      </div>
                      <MathContent as="div" className="pyq-question-text">{question.question_text}</MathContent>
                      {question.options?.length > 0 && (
                        <ol className="pyq-options" type="A">{question.options.map((option) => <li key={option.key}><b>{option.key}.</b> <MathContent>{option.text}</MathContent></li>)}</ol>
                      )}
                      {question.matrix_data && (
                        <div className="question-matrix-wrap"><table className="question-matrix"><tbody>{question.matrix_data.map((row, rowIndex) => <tr key={rowIndex}>{row.map((cell, colIndex) => <td key={colIndex}><MathContent>{cell}</MathContent></td>)}</tr>)}</tbody></table></div>
                      )}
                      {question.image_url && <img className="question-image" src={question.image_url.startsWith("http") ? question.image_url : `${API}${question.image_url}`} alt="Question diagram" />}
                    </article>
                  );
                })}
              </div>
            ) : (
              <EmptyState
                title={questions.length ? "No questions match those filters" : "No questions for this topic yet"}
                text={questions.length ? "Clear the search or choose another year." : "This topic is in the syllabus, but no matching questions have been imported yet."}
                action={questionSearch || yearFilter !== "all" ? "Clear filters" : undefined}
                onAction={() => { setQuestionSearch(""); setYearFilter("all"); }}
              />
            )}
          </section>
        </>
      ) : (
        <section className="pyq-start-state panel">
          <div className="pyq-start-mark" aria-hidden="true">↗</div>
          <h3>{selectedSubjectId ? "Choose a topic to begin" : "Start with a subject"}</h3>
          <p>{selectedSubjectId ? "Pick a topic above to see its past questions and available paper years." : "Select a subject and topic above to find questions for your revision."}</p>
        </section>
      )}
    </div>
  );
}
