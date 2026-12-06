import QuestionFigure from "./QuestionFigure.jsx";
import { percent } from "@/lib/coursePresentation.js";

import { Action, Eyebrow, ProgressLine, Tag } from "@/components/workspace/WorkspacePageUI.jsx";

import { ArrowRight, Bookmark, BookOpen, Check, CheckCircle2, ChevronDown, ChevronLeft, ChevronRight, CircleAlert, Sparkles, Trash2 } from "lucide-react";

import MathContent from "@/components/MathContent.jsx";
import { isMultiChoiceQuestion, optionKeyForQuestion } from "@/features/practice/questionPractice.js";
import { createQuestionStudyContext } from "@/lib/studyCompanionContext.js";

export default function PracticeSession({
  safePracticeIndex,
  visibleQuestions,
  hasPracticeProgress,
  practiceSummary,
  savedForCurrentTopic,
  setPage,
  hasLocalPracticeDrafts,
  practiceStorageKey,
  clearCurrentPracticeAttempts,
  practiceQuestion,
  practiceHistoryLoading,
  practiceHistoryError,
  practiceResults,
  practiceKey,
  practiceChecked,
  practiceSelected,
  practiceGrade,
  setPracticeSelections,
  setPracticeChecked,
  setAnswerErrors,
  currentPracticeDrafts,
  setPracticeDrafts,
  answerErrors,
  practiceAnswer,
  toggleSavedQuestion,
  busyBookmarks,
  bookmarks,
  checkPracticeAnswer,
  practiceHasAttempt,
  busyAnswers,
  topic,
  subjects,
  selectedSubjectId,
  selectedTopicId,
  paperCategory,
  w,
  setPracticeIndex,
}) {
return <section className="fresh-practice-mode" aria-label="Focused question practice">
                    <header className="fresh-practice-overview"><div><Eyebrow>FOCUSED PRACTICE</Eyebrow><h2>One question at a time</h2><p>Try it first. AcadBud only requests the verified answer after you check your attempt.</p><details className="ab-study-details is-compact"><summary>How attempts are saved <ChevronDown size={15} aria-hidden="true" /></summary><div><p className="fresh-practice-storage-note">Unsubmitted drafts stay in this browser tab. Submitted attempts are saved to your account; answer keys and solutions are never stored in practice history.</p></div></details></div><div className="fresh-practice-progress"><strong>Question {safePracticeIndex + 1} <span>of {visibleQuestions.length}</span></strong><ProgressLine value={percent(safePracticeIndex + 1, visibleQuestions.length)} label="Practice set progress" />{hasPracticeProgress && <small>Summary uses the latest saved outcome per question in this filtered set.</small>}</div></header>
                    <div className="fresh-practice-session-summary" aria-label="Practice attempt summary"><div><span>Attempted</span><strong>{practiceSummary.attempted}<small>/{practiceSummary.total}</small></strong></div><div><span>Checked</span><strong>{practiceSummary.checked}</strong></div><div className="is-positive"><span>Correct</span><strong>{practiceSummary.correct}</strong></div><div className="is-review"><span>Review</span><strong>{practiceSummary.incorrect + practiceSummary.needsReview}</strong></div>{practiceSummary.notChecked > 0 && <p>{practiceSummary.notChecked} attempt{practiceSummary.notChecked === 1 ? "" : "s"} still need checking.</p>}<div className="fresh-practice-summary-actions">{savedForCurrentTopic > 0 && <Action variant="quiet" onClick={() => setPage("bookmarks")}>Review saved questions ({savedForCurrentTopic}) <ArrowRight size={14} /></Action>}{hasLocalPracticeDrafts && practiceStorageKey && <Action variant="quiet" onClick={clearCurrentPracticeAttempts}><Trash2 size={13} /> Clear drafts</Action>}</div></div>
                    {practiceQuestion && <article className="fresh-practice-card" key={`practice-${practiceQuestion.id}`}>
                      <div className="fresh-practice-question-meta"><span className="fresh-question-entry-index">{String(safePracticeIndex + 1).padStart(2, "0")}<span>Q{practiceQuestion.question_no || safePracticeIndex + 1}</span></span><div className="fresh-question-meta-line"><Tag>{practiceQuestion.exam_year || "Year n/a"}</Tag><span>{String(practiceQuestion.exam_type || "Paper").replaceAll("-", " ")}</span>{practiceQuestion.paper_code && <span>{practiceQuestion.paper_code}</span>}<span>{practiceQuestion.marks ?? "—"} marks</span></div></div>{practiceHistoryLoading && <p className="fresh-practice-history-note" role="status">Loading previous attempts…</p>}{practiceHistoryError && <p className="fresh-practice-history-note is-error" role="status">{practiceHistoryError}</p>}{practiceResults[practiceKey] && !practiceChecked[practiceKey] && <p className="fresh-practice-history-note">Last recorded: {String(practiceResults[practiceKey].outcome || "unverified").replaceAll("_", " ")} · {practiceResults[practiceKey].attempt_count || 1} attempt{Number(practiceResults[practiceKey].attempt_count || 1) === 1 ? "" : "s"}</p>}
                      <MathContent as="div" className="fresh-question-text">{practiceQuestion.question_text || "Question text unavailable."}</MathContent>
                      <QuestionFigure item={practiceQuestion}/>
                      {practiceQuestion.translation && <details><summary>हिन्दी</summary><MathContent as="div">{practiceQuestion.translation}</MathContent></details>}
                      {practiceQuestion.matrix_data?.length > 0 && <div className="fresh-matrix-table"><table><tbody>{practiceQuestion.matrix_data.map((line,i) => <tr key={i}>{line.map((cell,j) => <td key={j}><MathContent>{cell}</MathContent></td>)}</tr>)}</tbody></table></div>}
                      {practiceQuestion.options?.length > 0 && <div className="fresh-practice-response-area"><fieldset className="fresh-practice-options"><legend>{isMultiChoiceQuestion(practiceQuestion) ? "Select all that apply" : "Choose one answer"}</legend>{practiceQuestion.options.map((option, index) => {
                        const optionKey = optionKeyForQuestion(option, index);
                        const selected = practiceSelected.includes(optionKey);
                        const isCorrect = Boolean(practiceGrade?.correctKeys?.includes(optionKey.toLocaleUpperCase()));
                        const inputType = isMultiChoiceQuestion(practiceQuestion) ? "checkbox" : "radio";
                        return <label key={optionKey} className={`fresh-practice-option${selected ? " is-selected" : ""}${isCorrect ? " is-correct" : ""}`}><input type={inputType} name={`practice-${practiceQuestion.id}`} value={optionKey} checked={selected} onChange={(event) => {
                          setPracticeSelections((state) => {
                            const before = state[practiceKey] || [];
                            const after = inputType === "radio" ? [optionKey] : event.target.checked ? [...before.filter((key) => key !== optionKey), optionKey] : before.filter((key) => key !== optionKey);
                            return { ...state, [practiceKey]: after };
                          });
                          setPracticeChecked((state) => ({ ...state, [practiceKey]: false }));
                          setAnswerErrors((state) => ({ ...state, [practiceKey]: "" }));
                        }} /><span className="fresh-practice-option-key">{optionKey}</span><span className="fresh-practice-option-copy"><MathContent>{option.text ?? String(option)}</MathContent></span>{isCorrect && <CheckCircle2 size={16} aria-label="Verified correct option" />}</label>;
                      })}</fieldset></div>}
                      {(!practiceQuestion.options || !practiceQuestion.options.length) && <label className="fresh-practice-written"><span>Your attempt <small>Submitted answers are saved to your account · not auto-graded</small></span><textarea rows={4} maxLength={8000} value={currentPracticeDrafts[practiceKey] || ""} onChange={(event) => { setPracticeDrafts((state) => ({ ...state, [practiceKey]: event.target.value })); setPracticeChecked((state) => ({ ...state, [practiceKey]: false })); setAnswerErrors((state) => ({ ...state, [practiceKey]: "" })); }} placeholder="Write your approach or answer before checking…" /></label>}
                      {practiceChecked[practiceKey] && <div className={`fresh-practice-feedback is-${practiceGrade?.status || "unverified"}`} role="status" aria-live="polite">
                        {practiceGrade?.status === "correct" ? <><CheckCircle2 size={17} /><span><b>Correct.</b> Your choice matches the verified answer key.</span></> : practiceGrade?.status === "incorrect" ? <><CircleAlert size={17} /><span><b>Not quite.</b> Compare your selection with the verified answer below.</span></> : practiceGrade?.status === "compare" ? <><BookOpen size={17} /><span><b>Compare your work.</b> Written responses are not automatically graded.</span></> : <><CircleAlert size={17} /><span><b>Cannot grade automatically.</b> A verified answer key is not available for this question; use any verified explanation below.</span></>}
                      </div>}
                      {answerErrors[practiceKey] && <p className="fresh-inline-error" role="alert">{answerErrors[practiceKey]}</p>}
                      {practiceChecked[practiceKey] && practiceAnswer && <section className="fresh-answer-reveal fresh-practice-answer-reveal"><Eyebrow>VERIFIED REFERENCE</Eyebrow>{practiceAnswer.answer_verified && practiceAnswer.correct_option_keys?.length > 0 && <p><b>Correct option{practiceAnswer.correct_option_keys.length === 1 ? "" : "s"}:</b> {practiceAnswer.correct_option_keys.join(", ")}</p>}{practiceAnswer.answer_verified && practiceAnswer.answer_text && <div><b>Answer</b><MathContent as="div">{practiceAnswer.answer_text}</MathContent></div>}{practiceAnswer.solution_verified && practiceAnswer.solution_text && <div><b>Solution</b><MathContent as="div">{practiceAnswer.solution_text}</MathContent></div>}{!practiceAnswer.answer_verified && !practiceAnswer.solution_verified && <p>No verified answer or solution is available for automatic checking yet.</p>}</section>}
                      <div className="fresh-practice-card-actions"><Action variant="outline" onClick={() => toggleSavedQuestion(practiceQuestion)} disabled={Boolean(busyBookmarks[practiceKey])}><Bookmark size={15} fill={bookmarks.some((item) => String(item.question_id) === practiceKey) ? "currentColor" : "none"} />{busyBookmarks[practiceKey] ? "Updating revision queue…" : bookmarks.some((item) => String(item.question_id) === practiceKey) ? "Saved for revision" : "Save for revision"}</Action><Action onClick={() => checkPracticeAnswer(practiceQuestion)} disabled={!practiceHasAttempt || Boolean(busyAnswers[practiceKey])}><Check size={15} />{busyAnswers[practiceKey] ? "Saving and checking…" : practiceChecked[practiceKey] ? "Check again" : "Check and save attempt"}</Action><Action variant="quiet" onClick={() => { const aiContext = createQuestionStudyContext({ question: practiceQuestion, subjectName: topic?.subjectName || subjects.find((item) => String(item.id) === String(selectedSubjectId))?.name, topicName: topic?.name, unitTitle: topic?.unitTitle || topic?.unit_title, sourcePage: "Question Lab", returnPage: "papers", returnQuery: { subject_id: selectedSubjectId || null, topic_id: selectedTopicId || null, category: paperCategory === "pyq" ? null : paperCategory } }); w.openStudyCompanionWithContext?.(aiContext); }}><Sparkles size={14} /> Ask Study assistant</Action></div>
                    </article>}
                    <nav className="fresh-practice-navigation" aria-label="Practice question navigation"><Action variant="outline" onClick={() => setPracticeIndex((index) => Math.max(0, index - 1))} disabled={safePracticeIndex <= 0}><ChevronLeft size={15} /> Previous</Action><span aria-live="polite">{safePracticeIndex + 1} / {visibleQuestions.length}</span><Action onClick={() => setPracticeIndex((index) => Math.min(visibleQuestions.length - 1, index + 1))} disabled={safePracticeIndex >= visibleQuestions.length - 1}>Next question <ChevronRight size={15} /></Action></nav>
                    {safePracticeIndex >= visibleQuestions.length - 1 && <p className="fresh-practice-end-note">End of this filtered set. Use the filters above to practise a different set of questions.</p>}
                  </section>;
}
