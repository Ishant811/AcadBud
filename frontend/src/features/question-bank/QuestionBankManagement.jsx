import QuestionEditor from "./QuestionEditor.jsx";
import QuestionQualityPanel from "./QuestionQualityPanel.jsx";
import QuestionCatalogue from "./QuestionCatalogue.jsx";
import { WorkspaceToast } from "@/components/ui/WorkspacePrimitives.jsx";

import { CheckCircle2, FileSpreadsheet, Plus, RefreshCw, ShieldCheck, Upload, X } from "lucide-react";

import { QBField, QBButton } from "@/features/question-bank/QuestionBankUI.jsx";

import { useQuestionBankManagement } from "./useQuestionBankManagement.jsx";
export default function QuestionBankManagement({workspace:w}) {
const {
  subjects,
  isAdmin,
  topics,
  questions,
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
  csvFile,
  setCsvFile,
  loading,
  topicLoading,
  busy,
  csvBusy,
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
  importCsv,
  setOption,
} = useQuestionBankManagement(w);

return <div className="fresh-workspace" data-workspace="question-authoring"><header className="fresh-page-head"><div className="fresh-heading-copy"><span className="fresh-overline">CONTENT OPERATIONS / AUTHORING</span><h1>Question studio</h1><p>Write questions, review their quality and manage verified answers.</p></div><div className="fresh-page-actions"><QBButton onClick={reload} disabled={loading || busy}><RefreshCw size={15} /> Refresh</QBButton>{!showEditor && <button className="fresh-action fresh-action-solid" onClick={() => { resetEditor(); setShowEditor(true); }} disabled={Boolean(topicError)} title={topicError ? "Refresh canonical topic data before authoring" : undefined}><Plus size={15} /> New question</button>}</div></header>
    {error && <div className="fresh-message is-error" role="alert">{error}<button onClick={() => setError("")} aria-label="Dismiss error"><X size={14} /></button></div>}{topicError && <div className="fresh-message is-error" role="alert"><span>{topicError} The last confirmed topic list is retained for reference, but saves are paused until topic data refreshes.</span><QBButton onClick={() => void reload()} disabled={loading || busy}><RefreshCw size={14} /> Retry topic data</QBButton></div>}{notice && !noticePersistent && <div className="ab-toast-region"><WorkspaceToast key={notice} message={notice} onDismiss={() => setNotice("")} /></div>}{notice && noticePersistent && <div className="fresh-message is-success" role="status"><CheckCircle2 size={16} />{notice}<button onClick={() => setNotice("")}><X size={14} /></button></div>}
    {!showEditor && <nav className="ab-studio-navigation" aria-label="Question studio sections">{[["library", "Question library"], ["quality", "Quality review"], ["imports", "Bulk upload"]].map(([key, label]) => <button type="button" key={key} className={studioSection === key ? "is-current" : ""} aria-current={studioSection === key ? "page" : undefined} onClick={() => setStudioSection(key)}>{label}{key === "library" && <small>{loading || questionLoadError ? "…" : questions.length} loaded</small>}</button>)}</nav>}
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
    <details open hidden={showEditor || studioSection !== "imports"} className="fresh-surface fresh-csv-disclosure"><summary><span><FileSpreadsheet size={18} /><b>Bulk import questions from CSV</b><small>Upload a question sheet. Duplicate records are skipped; review any row errors after import.</small></span><Upload size={16} /></summary><form className="fresh-csv-form" onSubmit={importCsv}><QBField label="CSV file"><input type="file" accept=".csv,text/csv" onChange={(e) => setCsvFile(e.target.files?.[0] || null)} required /></QBField><p>Required columns: subject_code, topic_code, exam_year, exam_type, question_no, question_text, marks. Optional JSON columns must contain valid arrays.</p><button className="fresh-action fresh-action-solid" disabled={csvBusy || !csvFile}>{csvBusy ? "Importing…" : <><Upload size={14} /> Import CSV</>}</button></form></details>
    <QuestionQualityPanel
  showEditor={showEditor}
  studioSection={studioSection}
  qualityResultUnavailable={qualityResultUnavailable}
  qualitySummary={qualitySummary}
  qualityFilter={qualityFilter}
  setQualityFilter={setQualityFilter}
/>
    <QuestionCatalogue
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
/>
    <p className="fresh-admin-footnote"><ShieldCheck size={14} /> Public flags do not bypass published syllabus visibility rules. Answer keys remain separate from normal question-list responses.</p>
  </div>;
}
