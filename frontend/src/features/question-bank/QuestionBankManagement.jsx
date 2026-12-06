import QuestionCsvImport from "./QuestionCsvImport.jsx";
import PaperStudio from "./PaperStudio.jsx";
import QuestionEditor from "./QuestionEditor.jsx";
import QuestionQualityPanel from "./QuestionQualityPanel.jsx";
import QuestionCatalogue from "./QuestionCatalogue.jsx";
import { WorkspaceToast } from "@/components/ui/WorkspacePrimitives.jsx";

import { CheckCircle2, Plus, RefreshCw, ShieldCheck, X } from "lucide-react";

import { QBButton } from "@/features/question-bank/QuestionBankUI.jsx";

import { useQuestionBankManagement } from "./useQuestionBankManagement.jsx";
export default function QuestionBankManagement({workspace:w}) {
const {
  subjects,
  isAdmin,
  topics,
  libraryOffset, more, changePage,
  search,
  setSearch,
  topicSearch,
  setTopicSearch,
  topicPickerOpen,
  setTopicPickerOpen,
  activeTopicIndex,
  setActiveTopicIndex,
  selectedSubject,
  setSelectedSubject,
  studioSection,
  setStudioSection,
  showEditor,
  setShowEditor,
  editingId,
  editorRef,
  form,
  setForm,
  options,
  matrixText,
  setMatrixText,
  setImageFile,
  loading,
  topicLoading,
  busy,
  error,
  setError,
  questionLoadError,
  topicError,
  notice,
  noticePersistent,
  setNotice,
  frequencyVerifyOnly,
  setFrequencyVerifyOnly,
  qualityFilter,
  setQualityFilter,
  loadTopics,
  reload,
  refreshQuestions,
  topicMap,
  selectedTopic,
  imagePreviewSrc,
  isChoice,
  matchingTopics,
  visibleTopics,
  catalogueBaseQuestions,
  knownTopicIds,
  qualityResultUnavailable,
  qualitySummary,
  visibleQuestions,
  chooseTopic,
  resetEditor,
  editQuestion,
  submitQuestion,
  removeQuestion,
  toggleFlag,
  togglePublic,
  setOption,
} = useQuestionBankManagement(w);

return <div className="fresh-workspace" data-workspace="question-authoring"><header className="fresh-page-head"><div className="fresh-heading-copy"><span className="fresh-overline">CONTENT OPERATIONS / AUTHORING</span><h1>Question studio</h1><p>Write questions, review their quality and manage verified answers.</p></div><div className="fresh-page-actions"><QBButton onClick={reload} disabled={loading || busy}><RefreshCw size={15} /> Refresh</QBButton>{!showEditor && <button className="fresh-action fresh-action-solid" onClick={() => { resetEditor(); setShowEditor(true); }} disabled={Boolean(topicError)} title={topicError ? "Refresh canonical topic data before authoring" : undefined}><Plus size={15} /> New question</button>}</div></header>
    {error && <div className="fresh-message is-error" role="alert">{error}<button onClick={() => setError("")} aria-label="Dismiss error"><X size={14} /></button></div>}{topicError && <div className="fresh-message is-error" role="alert"><span>{topicError} The last confirmed topic list is retained for reference, but saves are paused until topic data refreshes.</span><QBButton onClick={() => void reload()} disabled={loading || busy}><RefreshCw size={14} /> Retry topic data</QBButton></div>}{notice && !noticePersistent && <div className="ab-toast-region"><WorkspaceToast key={notice} message={notice} onDismiss={() => setNotice("")} /></div>}{notice && noticePersistent && <div className="fresh-message is-success" role="status"><CheckCircle2 size={16} />{notice}<button onClick={() => setNotice("")}><X size={14} /></button></div>}
    {!showEditor && <nav className="ab-studio-navigation" aria-label="Question studio sections">{[["papers", "Source papers"], ["library", "Question library"], ["quality", "Quality review"], ["imports", "Standalone CSV"]].map(([key, label]) => <button type="button" key={key} className={studioSection === key ? "is-current" : ""} aria-current={studioSection === key ? "page" : undefined} onClick={() => setStudioSection(key)}>{label}</button>)}</nav>}
    {!showEditor && studioSection === "papers" && <PaperStudio api={w.questionBankApi} topics={topics} onPublished={refreshQuestions} />}
    {showEditor && <QuestionEditor
  editorRef={editorRef}
  editingId={editingId}
  resetEditor={resetEditor}
  setShowEditor={setShowEditor}
  submitQuestion={submitQuestion}
  topicPickerOpen={topicPickerOpen}
  visibleTopics={visibleTopics}
  activeTopicIndex={activeTopicIndex}
  topicSearch={topicSearch}
  setTopicPickerOpen={setTopicPickerOpen}
  setActiveTopicIndex={setActiveTopicIndex}
  setTopicSearch={setTopicSearch}
  setForm={setForm}
  chooseTopic={chooseTopic}
  topicLoading={topicLoading}
  topicError={topicError}
  loadTopics={loadTopics}
  form={form}
  matchingTopics={matchingTopics}
  topics={topics}
  selectedTopic={selectedTopic}
  setImageFile={setImageFile}
  isChoice={isChoice}
  options={options}
  setOption={setOption}
  matrixText={matrixText}
  setMatrixText={setMatrixText}
  imagePreviewSrc={imagePreviewSrc}
  busy={busy}
/>}
    {!showEditor && studioSection === "imports" && <QuestionCsvImport api={w.questionBankApi} onImported={refreshQuestions} />}
    <QuestionQualityPanel
  showEditor={showEditor}
  studioSection={studioSection}
  qualityResultUnavailable={qualityResultUnavailable}
  qualitySummary={qualitySummary}
  qualityFilter={qualityFilter}
  setQualityFilter={setQualityFilter}
/>
    {studioSection !== "papers" && <QuestionCatalogue
  showEditor={showEditor}
  studioSection={studioSection}
  qualityFilter={qualityFilter}
  loading={loading}
  questionLoadError={questionLoadError}
  topicError={topicError}
  selectedSubject={selectedSubject}
  visibleQuestions={visibleQuestions}
  search={search}
  setSearch={setSearch}
  setSelectedSubject={setSelectedSubject}
  subjects={subjects}
  frequencyVerifyOnly={frequencyVerifyOnly}
  setFrequencyVerifyOnly={setFrequencyVerifyOnly}
  reload={reload}
  busy={busy}
  topicMap={topicMap}
  knownTopicIds={knownTopicIds}
  catalogueBaseQuestions={catalogueBaseQuestions}
  isAdmin={isAdmin}
  editQuestion={editQuestion}
  toggleFlag={toggleFlag}
  togglePublic={togglePublic}
  removeQuestion={removeQuestion}
  setQualityFilter={setQualityFilter}
/>}
    {studioSection === "library" && !showEditor && !loading && !questionLoadError && (more || libraryOffset > 0) && <nav className="qb-pager" aria-label="Question library pages"><QBButton disabled={!libraryOffset} onClick={() => changePage(Math.max(0,libraryOffset-100))}>Previous</QBButton><span>Page {1+libraryOffset/100}</span><QBButton disabled={!more} onClick={() => changePage(libraryOffset+100)}>Next</QBButton></nav>}
    <p className="fresh-admin-footnote"><ShieldCheck size={14} /> Public flags do not bypass published syllabus visibility rules. Answer keys remain separate from normal question-list responses.</p>
  </div>;
}
