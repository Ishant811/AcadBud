import PracticeSession from "./PracticeSession.jsx";
import PaperReader from "./PaperReader.jsx";
import { useSearchParams } from "react-router-dom";
import QuestionEntry from "./QuestionEntry.jsx";
import { courseTone } from "@/lib/coursePresentation.js";
import { PAGE_LABELS } from "@/app/navigation.js";

import { WorkspaceLoading } from "@/components/ui/WorkspacePrimitives.jsx";
import { PageHeader, Action, Eyebrow, BlankSlate, StaleDataNotices, Tag } from "@/components/workspace/WorkspacePageUI.jsx";

import { WorkspaceSelect } from "@/components/ui/WorkspaceControls.jsx";

import { ArrowLeft, ArrowRight, ArrowUpRight, BookOpen, ChevronDown, CircleAlert, FileQuestion, ListChecks, RefreshCw, Search, X } from "lucide-react";

import { useQuestionLab } from "./useQuestionLab.jsx";
export default function QuestionLabPage({workspace:w}) {
  const [params, setParams] = useSearchParams();
  if (params.get("view") !== "topic-practice") return <PaperReader workspace={w}/>;
  return <><button className="qb-return" onClick={() => { const next = new URLSearchParams(params); next.delete("view"); setParams(next); }}>Back to question bank</button><TopicPractice workspace={w}/></>;
}

function TopicPractice({workspace:w}) {
const {
  selectedSubjectId,
  syllabus,
  frequency,
  selectedTopicId,
  setSelectedTopicId,
  paperCategory,
  setPaperCategory,
  selectedPracticeCollege,
  setSelectedPracticeCollege,
  questionsLoading,
  questionsError,
  questionsStale,
  retryQuestions,
  practiceCollegesLoading,
  practiceCollegesError,
  practiceCollegesStale,
  retryPracticeColleges,
  catalogueLoading,
  catalogueError,
  catalogueStale,
  retryCatalogue,
  syllabusLoading,
  syllabusError,
  syllabusStale,
  retrySyllabus,
  frequencyStale,
  setPage,
  subjects,
  topicRows,
  practiceColleges,
  questions,
  bookmarks,
  query,
  setQuery,
  filtersOpen,
  setFiltersOpen,
  filtersId,
  year,
  setYear,
  order,
  setOrder,
  questionOrder,
  setQuestionOrder,
  answers,
  busyAnswers,
  busyBookmarks,
  answerErrors,
  setAnswerErrors,
  resultsMotion,
  questionViewMode,
  setQuestionViewMode,
  setPracticeIndex,
  setPracticeSelections,
  setPracticeDrafts,
  practiceChecked,
  setPracticeChecked,
  practiceResults,
  practiceHistoryLoading,
  practiceHistoryError,
  practiceStorageKey,
  currentPracticeDrafts,
  topic,
  topicFrequency,
  orderedTopics,
  years,
  visibleQuestions,
  setSubject,
  toggleAnswer,
  checkPracticeAnswer,
  toggleSavedQuestion,
  hasActiveQuestionFilters,
  safePracticeIndex,
  practiceQuestion,
  practiceKey,
  practiceSelected,
  practiceAnswer,
  practiceGrade,
  practiceHasAttempt,
  practiceSummary,
  hasPracticeProgress,
  hasLocalPracticeDrafts,
  savedForCurrentTopic,
  clearCurrentPracticeAttempts,
} = useQuestionLab(w);

return <div className="fresh-workspace fresh-question-lab-workspace" data-workspace="question-lab" data-question-view={questionViewMode}>
    <PageHeader page="papers" title={PAGE_LABELS.papers} description="Choose a subject, find a topic and work through your course questions." actions={<div className="fresh-question-page-actions">{selectedTopicId && <Action variant="outline" onClick={() => setPage("subjects", { subject_id: selectedSubjectId || null, topic_id: selectedTopicId })}><ArrowLeft size={15} /> Back to syllabus</Action>}<Action onClick={() => setPage("quiz-lab", { subject_id: selectedSubjectId || null, topic_id: selectedTopicId || null, category: paperCategory, search: query.trim() || null, exam_year: year === "all" ? null : year })}><ListChecks size={15} /> Build quiz from {selectedTopicId ? "topic" : "scope"}</Action><div className="fresh-mode-switch" role="group" aria-label="Question collection"><button className={paperCategory === "pyq" ? "active" : ""} onClick={() => setPaperCategory("pyq")} aria-pressed={paperCategory === "pyq"}>Official PYQs</button><button className={paperCategory === "practice" ? "active" : ""} onClick={() => setPaperCategory("practice")} aria-pressed={paperCategory === "practice"}>Practice bank</button></div></div>} />
    <StaleDataNotices items={[
      { stale: catalogueStale, label: "subject catalogue", retry: retryCatalogue },
      { stale: syllabusStale, label: "selected syllabus", retry: retrySyllabus },
      { stale: frequencyStale, label: "PYQ frequency", retry: w.retryFrequency },
      { stale: practiceCollegesStale, label: "practice-bank scope", retry: retryPracticeColleges },
      { stale: questionsStale, label: "question results", retry: retryQuestions },
    ]} />
    {!selectedSubjectId ? <section className="ab-question-library" aria-label="Question bank subjects"><div className="ab-library-intro"><span className="ab-library-icon"><FileQuestion size={26} /></span><div><Eyebrow>YOUR QUESTION COLLECTIONS</Eyebrow><h2>What are you practising today?</h2><p>Start with a subject. Topic filters, past papers and practice mode are inside.</p></div></div>{catalogueLoading ? <WorkspaceLoading variant="cards" label="Loading your subjects" /> : catalogueError && !subjects.length ? <BlankSlate icon={CircleAlert} title="Subject catalogue unavailable" body="Your course subjects could not be loaded." action={<Action variant="outline" onClick={() => void retryCatalogue().catch(() => {})}>Retry catalogue</Action>} /> : subjects.length ? <div className="ab-question-collections">{subjects.map((subject) => <button className={`ab-question-collection tone-${courseTone(subject)}`} type="button" key={subject.id} onClick={() => setSubject(String(subject.id))}><div className="ab-collection-top"><span>{subject.code || "COURSE"}</span><FileQuestion size={22} /></div><h3>{subject.name}</h3><p>{subject.type || "Course question collection"}</p><div className="ab-collection-footer"><span>Browse topics & questions</span><ArrowUpRight size={17} /></div></button>)}</div> : <BlankSlate icon={BookOpen} title="No subjects available" body="Add your course subjects from the syllabus page." action={<Action onClick={() => setPage("subjects")}>Choose subjects</Action>} />}</section> : <div className="fresh-question-workspace">
      <aside className="fresh-question-sidebar"><button type="button" className="ab-back-link" onClick={() => setSubject("")}><ArrowLeft size={15} /> All question collections</button>
        <div className="fresh-sidebar-block">
          <Eyebrow>01 / SUBJECT</Eyebrow>
          <label className="fresh-select-field"><span>Choose subject</span><WorkspaceSelect aria-label="Choose subject" value={selectedSubjectId || ""} onChange={(event) => setSubject(event.target.value)}><option value="">Select subject</option>{subjects.map((subject) => <option key={subject.id} value={subject.id}>{subject.code ? `${subject.code} · ` : ""}{subject.name}</option>)}</WorkspaceSelect></label>
        </div>
        <div className="fresh-sidebar-block">
          <div className="fresh-section-title"><div><Eyebrow>02 / TOPIC INDEX</Eyebrow><h2>Find a topic</h2></div><Tag>{topicRows.length}</Tag></div>
          <label className="fresh-select-field"><span>Sort order</span><WorkspaceSelect aria-label="Sort order" value={order} onChange={(event) => setOrder(event.target.value)}><option value="syllabus">Official syllabus order</option><option value="frequency">Verified frequency first</option></WorkspaceSelect></label>
          <div className="fresh-topic-index">{(order === "frequency" ? orderedTopics : topicRows).map((item) => {
            const row = frequency?.topics?.find((entry) => String(entry.topic_id) === String(item.id));
            const selected = String(item.id) === String(selectedTopicId);
            return <button key={item.id} className={`fresh-topic-index-choice${selected ? " active" : ""}`} aria-pressed={selected} onClick={() => { setSelectedTopicId(String(item.id)); setQuery(""); setYear("all"); }}><span className="fresh-topic-index-unit">{String(item.unitNumber || "—").padStart(2, "0")}</span><span className="fresh-topic-index-copy"><b>{item.name}</b><small>{item.unitTitle || item.unit_title || "Syllabus topic"}</small></span>{order === "frequency" && <strong>{row?.frequency_available && row?.papers_with_topic != null ? row.papers_with_topic : "—"}</strong>}</button>;
          })}
          {!topicRows.length && (catalogueLoading || syllabusLoading) ? <WorkspaceLoading variant="syllabus" label="Loading your authorized topics" /> : !topicRows.length && catalogueError && !subjects.length ? <BlankSlate icon={CircleAlert} title="Subject catalogue unavailable" body="Your authorized subjects could not be loaded." action={<Action variant="outline" onClick={() => { void retryCatalogue().catch(() => {}); }}>Retry catalogue <RefreshCw size={14} /></Action>} /> : !topicRows.length && syllabusError ? <BlankSlate icon={CircleAlert} title="Topics unavailable" body="The selected subject's syllabus could not be loaded." action={<Action variant="outline" onClick={() => { void retrySyllabus().catch(() => {}); }}>Retry syllabus <RefreshCw size={14} /></Action>} /> : !topicRows.length ? <BlankSlate icon={BookOpen} title="No topics available" body="Topics will appear once a syllabus is available for this subject." /> : null}</div>
        </div>
      </aside>
      <div className="fresh-question-main">
        {topic ? <>
          <div className="fresh-question-topic-banner fresh-question-topic-banner-interaction" key={`question-topic-${topic.id}`}>
            <div><Eyebrow>{topic.code || "SELECTED TOPIC"} / UNIT {topic.unitNumber || "—"}</Eyebrow><h2>{topic.name}</h2><p>{topic.unitTitle || syllabus?.name || "Official syllabus topic"}</p></div>
            <div className="fresh-topic-frequency"><strong>{topicFrequency?.frequency_available && topicFrequency.papers_with_topic != null ? topicFrequency.papers_with_topic : "—"}</strong><span>{topicFrequency?.frequency_available ? "verified paper appearances" : "frequency unavailable"}</span></div>
          </div>
          <div className="fresh-question-controls">
            <label className="fresh-search"><Search size={16} /><input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search text, year or paper code" aria-label="Search questions" /></label>
            <Action variant="outline" ariaExpanded={filtersOpen} ariaControls={filtersId} onClick={() => setFiltersOpen((open) => !open)}><ListChecks size={15} /> Filters{year !== "all" || questionOrder !== "newest" || (paperCategory === "practice" && selectedPracticeCollege) ? " (active)" : ""}<ChevronDown size={14} /></Action>
            <span className="fresh-result-count" role="status" aria-live="polite">{questionsLoading ? "Loading questions…" : questionsError ? "Questions unavailable" : questionsStale ? `${visibleQuestions.length} ${visibleQuestions.length === 1 ? "question" : "questions"} · last loaded` : `${visibleQuestions.length} ${visibleQuestions.length === 1 ? "question" : "questions"}`}</span>
            {hasActiveQuestionFilters && <Action className="fresh-filter-clear" variant="quiet" onClick={() => { setQuery(""); setYear("all"); setQuestionOrder("newest"); if (paperCategory === "practice") setSelectedPracticeCollege(""); }}><X size={14} /> Clear filters</Action>}
          </div>
          <div id={filtersId} className="ab-question-filter-options" role="group" aria-label="Additional question filters" hidden={!filtersOpen}>{filtersOpen && <>
            <label className="fresh-inline-select"><span>Year</span><WorkspaceSelect aria-label="Year" value={year} onChange={(event) => setYear(event.target.value)}><option value="all">All years</option>{years.map((value) => <option key={value} value={value}>{value}</option>)}</WorkspaceSelect></label>
            <label className="fresh-inline-select fresh-question-order"><span>Order</span><WorkspaceSelect value={questionOrder} onChange={(event) => setQuestionOrder(event.target.value)} aria-label="Sort questions"><option value="newest">Newest paper</option><option value="oldest">Oldest paper</option><option value="paper">Paper / question</option><option value="imported">Imported order</option></WorkspaceSelect></label>
            {paperCategory === "practice" && practiceColleges.length > 0 && <label className="fresh-inline-select"><span>College</span><WorkspaceSelect aria-label="College" value={selectedPracticeCollege} onChange={(event) => setSelectedPracticeCollege(event.target.value)}><option value="">All colleges</option>{practiceColleges.map((college) => <option key={college} value={college}>{college}</option>)}</WorkspaceSelect></label>}
          </>}</div>
          <div className="fresh-question-view-switch" role="group" aria-label="Question display mode">
            <div><Eyebrow>HOW DO YOU WANT TO STUDY?</Eyebrow><p>Browse the full list or focus on one question at a time.</p></div>
            <div className="fresh-mode-switch"><button className={questionViewMode === "browse" ? "active" : ""} onClick={() => setQuestionViewMode("browse")} aria-pressed={questionViewMode === "browse"}>Browse list</button><button className={questionViewMode === "practice" ? "active" : ""} onClick={() => setQuestionViewMode("practice")} aria-pressed={questionViewMode === "practice"}>Practice mode</button></div>
          </div>
          {paperCategory === "practice" && practiceCollegesLoading ? <WorkspaceLoading label="Loading available practice-college filters" />
            : paperCategory === "practice" && practiceCollegesError ? <BlankSlate icon={CircleAlert} title="Practice bank unavailable" body="AcadBud could not load the practice-bank scope for this subject, so it has not assumed that the bank is empty." action={<Action variant="outline" onClick={() => { void retryPracticeColleges().catch(() => {}); }}>Retry practice bank <RefreshCw size={14} /></Action>} />
              : questionsLoading ? <WorkspaceLoading variant="questions" label="Loading verified question records" />
                : questionsError ? <BlankSlate icon={CircleAlert} title="Questions could not be loaded" body="Your topic and filters are unchanged. Retry the request when the connection or access issue is resolved." action={<Action variant="outline" onClick={() => { void retryQuestions().catch(() => {}); }}>Retry questions <RefreshCw size={14} /></Action>} />
                  : visibleQuestions.length ? questionViewMode === "practice" ? <PracticeSession
  safePracticeIndex={safePracticeIndex}
  visibleQuestions={visibleQuestions}
  hasPracticeProgress={hasPracticeProgress}
  practiceSummary={practiceSummary}
  savedForCurrentTopic={savedForCurrentTopic}
  setPage={setPage}
  hasLocalPracticeDrafts={hasLocalPracticeDrafts}
  practiceStorageKey={practiceStorageKey}
  clearCurrentPracticeAttempts={clearCurrentPracticeAttempts}
  practiceQuestion={practiceQuestion}
  practiceHistoryLoading={practiceHistoryLoading}
  practiceHistoryError={practiceHistoryError}
  practiceResults={practiceResults}
  practiceKey={practiceKey}
  practiceChecked={practiceChecked}
  practiceSelected={practiceSelected}
  practiceGrade={practiceGrade}
  setPracticeSelections={setPracticeSelections}
  setPracticeChecked={setPracticeChecked}
  setAnswerErrors={setAnswerErrors}
  currentPracticeDrafts={currentPracticeDrafts}
  setPracticeDrafts={setPracticeDrafts}
  answerErrors={answerErrors}
  practiceAnswer={practiceAnswer}
  toggleSavedQuestion={toggleSavedQuestion}
  busyBookmarks={busyBookmarks}
  bookmarks={bookmarks}
  checkPracticeAnswer={checkPracticeAnswer}
  practiceHasAttempt={practiceHasAttempt}
  busyAnswers={busyAnswers}
  topic={topic}
  subjects={subjects}
  selectedSubjectId={selectedSubjectId}
  selectedTopicId={selectedTopicId}
  paperCategory={paperCategory}
  w={w}
  setPracticeIndex={setPracticeIndex}
/> : <div className={`fresh-question-stream fresh-question-stream-interaction${resultsMotion ? " is-updating" : ""}`} key={`questions-${topic.id}-${paperCategory}`}>{visibleQuestions.map((item, index) => {
                    const saved = bookmarks.some((bookmark) => String(bookmark.question_id) === String(item.id));
                    const answer = answers[String(item.id)];
                    return <QuestionEntry key={item.id}
  item={item}
  index={index}
  saved={saved}
  toggleSavedQuestion={toggleSavedQuestion}
  busyBookmarks={busyBookmarks}
  toggleAnswer={toggleAnswer}
  busyAnswers={busyAnswers}
  answer={answer}
  answerErrors={answerErrors}
/>;
                  })}</div> : <BlankSlate icon={FileQuestion} title={questions.length ? "No questions match" : "No questions available for this topic"} body={questions.length ? "Try another year or remove the search filter." : "This topic is part of the syllabus, but matching questions have not been imported."} action={(query || year !== "all") ? <Action variant="quiet" onClick={() => { setQuery(""); setYear("all"); }}>Clear filters</Action> : null} />}
        </> : catalogueLoading || syllabusLoading ? <div className="fresh-question-empty" role="status" aria-live="polite"><span className="fresh-large-symbol"><BookOpen size={26} /></span><Eyebrow>QUESTION LAB</Eyebrow><h2>Loading your syllabus…</h2><p>Authorized subjects and topics are being refreshed.</p></div> : syllabusError && !syllabus ? <div className="fresh-question-empty"><span className="fresh-large-symbol"><CircleAlert size={26} /></span><Eyebrow>QUESTION LAB</Eyebrow><h2>Topic index unavailable.</h2><p>The syllabus could not be loaded, so question availability cannot be determined yet.</p><Action variant="outline" onClick={() => { void retrySyllabus().catch(() => {}); }}>Retry syllabus <RefreshCw size={14} /></Action></div> : catalogueError && !subjects.length ? <div className="fresh-question-empty"><span className="fresh-large-symbol"><CircleAlert size={26} /></span><Eyebrow>QUESTION LAB</Eyebrow><h2>Subject catalogue unavailable.</h2><p>Your existing selection has been preserved. Try loading the catalogue again.</p><Action variant="outline" onClick={() => { void retryCatalogue().catch(() => {}); }}>Retry catalogue <RefreshCw size={14} /></Action></div> : <div className="fresh-question-empty"><span className="fresh-large-symbol"><FileQuestion size={26} /></span><Eyebrow>QUESTION LAB</Eyebrow><h2>Choose a topic to begin.</h2><p>Select a subject and then a topic from the index. AcadBud will show the available question records and metadata for that selection.</p><Action onClick={() => setPage("subjects", { subject_id: selectedSubjectId || null })}>Open syllabus <ArrowRight size={15} /></Action></div>}
      </div>
    </div>}
  </div>;
}
