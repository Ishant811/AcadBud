import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Check, CheckCircle2, ClipboardCheck, FileSpreadsheet, Pencil, Plus, RefreshCw, Search, ShieldCheck, Trash2, Upload, X } from "lucide-react";
import MathContent from "@/components/MathContent.jsx";
import { API } from "@/lib/config.js";
import { parseMatrixPreview } from "./questionPreview.js";
import { filterCanonicalTopics } from "./topicSearch.js";
import { getQuestionQualityWarnings, questionMatchesQualityFilter, summarizeQuestionQuality } from "./questionQuality.js";

const EMPTY = {
  topic_id: "", exam_year: "", exam_type: "", question_no: "", paper_code: "", question_text: "", marks: "", category: "", college: "", image: "", question_type: "descriptive", answer_text: "", solution_text: "",
};
const EMPTY_OPTIONS = ["A", "B", "C", "D"].map((key) => ({ key, text: "", is_correct: false }));
const EMPTY_MATRIX = [["", ""], ["", ""]];
const QUALITY_FILTERS = [
  { value: "all", label: "All loaded", count: (summary) => summary.totalRecords },
  { value: "needs_review", label: "Needs review", count: (summary) => summary.recordsWithIssues },
  { value: "metadata", label: "Paper metadata", count: (summary) => summary.categoryRecords.metadata },
  { value: "structure", label: "Question structure", count: (summary) => summary.categoryRecords.structure },
  { value: "verification", label: "Verification", count: (summary) => summary.categoryRecords.verification },
  { value: "duplicates", label: "Possible duplicates", count: (summary) => summary.categoryRecords.duplicates },
  { value: "mapping", label: "Topic mapping", count: (summary) => summary.categoryRecords.mapping },
];
function QBField({ label, children, hint, className = "" }) { return <label className={`fresh-field ${className}`.trim()}><span>{label}</span>{children}{hint ? <small>{hint}</small> : null}</label>; }
function QBButton({ children, ...props }) { return <button className="fresh-action fresh-action-outline" {...props}>{children}</button>; }
function QBTag({ children, tone = "default" }) { return <span className={`fresh-tag tag-${tone}`}>{children}</span>; }

function FreshQuestionPreview({ form, options, matrixText, selectedTopic, imageSrc }) {
  const matrixPreview = useMemo(
    () => form.question_type === "matrix" ? parseMatrixPreview(matrixText) : { rows: null, error: "" },
    [form.question_type, matrixText],
  );
  const previewOptions = options.filter((option) => String(option.text || "").trim());
  const hasMatrixContent = Boolean(matrixPreview.rows?.some((row) => row.some((cell) => String(cell ?? "").trim())));
  const hasQuestion = String(form.question_text || "").trim().length > 0;
  return (
    <section className="fresh-question-live-preview" aria-label="Student-facing question preview">
      <div className="fresh-question-preview-heading">
        <div>
          <span className="fresh-overline">STUDENT VIEW / LIVE PREVIEW</span>
          <h3>How this question will appear</h3>
          <p>Formatting preview only. Draft answers and correctness flags are never shown here.</p>
        </div>
        <span className="fresh-preview-status"><span aria-hidden="true" /> Live</span>
      </div>
      <article className="fresh-question-preview-paper">
        <div className="fresh-question-meta-line">
          {form.exam_year && <QBTag>{form.exam_year}</QBTag>}
          {form.exam_type && <span>{String(form.exam_type).replaceAll("-", " ")}</span>}
          {form.paper_code && <span>{form.paper_code}</span>}
          {form.question_no && <span>Q. {form.question_no}</span>}
          {form.marks !== "" && <span>{form.marks} marks</span>}
        </div>
        {selectedTopic && <p className="fresh-question-preview-topic">{selectedTopic.subjectCode} · {selectedTopic.unit} · {selectedTopic.name}</p>}
        {hasQuestion ? (
          <MathContent as="div" className="fresh-question-preview-prompt">{form.question_text}</MathContent>
        ) : (
          <p className="fresh-question-preview-placeholder">Enter the question text to see the formatted preview.</p>
        )}
        {previewOptions.length > 0 && (
          <ol className="fresh-question-preview-options" type="A">
            {previewOptions.map((option, index) => (
              <li key={`${option.key || index}-preview`}>
                <b>{option.key || String.fromCharCode(65 + index)}.</b>
                <MathContent>{option.text}</MathContent>
              </li>
            ))}
          </ol>
        )}
        {form.question_type === "matrix" && (
          matrixPreview.rows ? (
            hasMatrixContent ? (
              <div className="fresh-question-preview-matrix-wrap">
                <table className="fresh-question-preview-matrix"><tbody>
                  {matrixPreview.rows.map((row, rowIndex) => (
                    <tr key={rowIndex}>{row.map((cell, cellIndex) => (
                      <td key={cellIndex}><MathContent>{String(cell ?? "")}</MathContent></td>
                    ))}</tr>
                  ))}
                </tbody></table>
              </div>
            ) : <p className="fresh-question-preview-placeholder">Enter values in the matrix editor to preview the table.</p>
          ) : <p className="fresh-question-preview-warning">Matrix preview unavailable: {matrixPreview.error}</p>
        )}
        {imageSrc && <img className="fresh-question-preview-image" src={imageSrc} alt="Question figure preview" />}
        {!hasQuestion && previewOptions.length === 0 && !hasMatrixContent && !imageSrc && (
          <p className="fresh-question-preview-footnote">Your text, choices, matrix and figure will update here as you edit them.</p>
        )}
      </article>
    </section>
  );
}

export default function FreshQuestionBank({ workspace }) {
  const { questionBankApi, subjects = [], context } = workspace;
  const isAdmin = Boolean(context?.is_platform_admin);
  const [topics, setTopics] = useState([]); const [questions, setQuestions] = useState([]);
  const [search, setSearch] = useState(""); const [debouncedSearch, setDebouncedSearch] = useState(""); const debouncedSearchRef = useRef(""); const searchEffectReady = useRef(false); const questionRequestRef = useRef(0); const [topicSearch, setTopicSearch] = useState(""); const [topicPickerOpen, setTopicPickerOpen] = useState(false); const [activeTopicIndex, setActiveTopicIndex] = useState(0); const [selectedSubject, setSelectedSubject] = useState("all");
  const [showEditor, setShowEditor] = useState(false); const [editingId, setEditingId] = useState(null); const editorRef = useRef(null);
  const [form, setForm] = useState(EMPTY); const [options, setOptions] = useState(EMPTY_OPTIONS); const [matrixText, setMatrixText] = useState(JSON.stringify(EMPTY_MATRIX, null, 2));
  const [imageFile, setImageFile] = useState(null); const [imagePreviewUrl, setImagePreviewUrl] = useState(""); const [currentImageUrl, setCurrentImageUrl] = useState(""); const [csvFile, setCsvFile] = useState(null); const [loading, setLoading] = useState(true); const [topicLoading, setTopicLoading] = useState(true); const [busy, setBusy] = useState(false); const [csvBusy, setCsvBusy] = useState(false); const [error, setError] = useState(""); const [questionLoadError, setQuestionLoadError] = useState(""); const [topicError, setTopicError] = useState(""); const [notice, setNotice] = useState(""); const [frequencyVerifyOnly, setFrequencyVerifyOnly] = useState(false); const [qualityFilter, setQualityFilter] = useState("all"); const topicRequestRef = useRef(0);
  const loadTopics = useCallback(async () => {
    const requestId = ++topicRequestRef.current;
    setTopicLoading(true);
    try {
      const subjectResult = typeof questionBankApi.listSubjects === "function" ? await questionBankApi.listSubjects() : subjects;
      const currentSubjects = Array.isArray(subjectResult)
        ? subjectResult
        : Array.isArray(subjectResult?.items)
          ? subjectResult.items
          : null;
      if (!currentSubjects) throw new Error("The subject catalogue returned an unexpected response.");
      const results = await Promise.allSettled(currentSubjects.map(async (subject) => {
        const detail = await questionBankApi.getSubjectSyllabus(subject.id);
        return (detail.units || []).flatMap((unit) => (unit.topics || []).map((topic) => ({ id: topic.id, name: topic.name, code: topic.code, unit: unit.title, unitNumber: unit.number, subjectCode: subject.code, subjectName: subject.name, subjectId: subject.id })));
      }));
      const failed = results.filter((result) => result.status === "rejected");
      if (failed.length) throw new Error(`Canonical topic data could not be refreshed for ${failed.length} subject${failed.length === 1 ? "" : "s"}. Retry before creating or editing a question.`);
      const list = results.flatMap((result) => result.value);
      if (requestId === topicRequestRef.current) {
        setTopics(list);
        setTopicError("");
        setForm((current) => current.topic_id && !list.some((topic) => String(topic.id) === String(current.topic_id))
          ? { ...current, topic_id: "" }
          : current);
      }
      return list;
    } catch (e) {
      if (requestId === topicRequestRef.current) setTopicError(e.message || "Canonical topic data could not be refreshed.");
      throw e;
    } finally {
      if (requestId === topicRequestRef.current) setTopicLoading(false);
    }
  }, [questionBankApi, subjects]);
  useEffect(() => {
    if (!imageFile) {
      setImagePreviewUrl("");
      return undefined;
    }
    const objectUrl = window.URL.createObjectURL(imageFile);
    setImagePreviewUrl(objectUrl);
    return () => window.URL.revokeObjectURL(objectUrl);
  }, [imageFile]);
  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(search.trim()), 250);
    return () => window.clearTimeout(timer);
  }, [search]);
  useEffect(() => { debouncedSearchRef.current = debouncedSearch; }, [debouncedSearch]);
  const loadQuestions = useCallback(async (query = "") => {
    const requestId = ++questionRequestRef.current;
    setLoading(true);
    setQuestionLoadError("");
    try {
      const params = new URLSearchParams({ limit: "100" });
      if (query.trim()) params.set("search", query.trim());
      const list = await questionBankApi.listQuestions(params);
      if (requestId === questionRequestRef.current) setQuestions(list || []);
      return list || [];
    } catch (e) {
      if (requestId === questionRequestRef.current) setQuestionLoadError(e.message || "Could not load question records.");
      throw e;
    } finally {
      if (requestId === questionRequestRef.current) setLoading(false);
    }
  }, [questionBankApi]);
  const reload = useCallback(async (query = debouncedSearchRef.current) => {
    setError("");
    await Promise.allSettled([loadTopics(), loadQuestions(query)]);
  }, [loadQuestions, loadTopics]);
  useEffect(() => { void reload(""); }, [reload]);
  useEffect(() => {
    if (!showEditor || !editorRef.current) return undefined;
    const editor = editorRef.current;
    const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    editor.scrollIntoView({ behavior: reducedMotion ? "auto" : "smooth", block: "start" });
    const focusTimer = window.setTimeout(() => {
      const target = editor.querySelector(editingId ? '[data-editor-initial-focus="question"]' : '[data-editor-initial-focus="topic"]');
      target?.focus({ preventScroll: true });
    }, reducedMotion ? 0 : 240);
    return () => window.clearTimeout(focusTimer);
  }, [showEditor, editingId]);
  useEffect(() => {
    if (!searchEffectReady.current) {
      searchEffectReady.current = true;
      return;
    }
    void loadQuestions(debouncedSearch).catch(() => {});
  }, [debouncedSearch, loadQuestions]);
  const topicMap = useMemo(() => new Map(topics.map((t) => [String(t.id), t])), [topics]);
  const selectedTopic = topicMap.get(String(form.topic_id));
  const savedImageUrl = currentImageUrl || (form.image
    ? (/^https?:\/\//i.test(form.image)
      ? form.image
      : form.image.startsWith("/")
        ? `${API}${form.image}`
        : `${API}/uploads/${encodeURIComponent(form.image)}`)
    : "");
  const imagePreviewSrc = imageFile ? imagePreviewUrl : savedImageUrl;
  const isChoice = ["single_choice", "multiple_choice"].includes(form.question_type);
  const matchingTopics = useMemo(() => filterCanonicalTopics(topics, topicSearch), [topics, topicSearch]);
  const visibleTopics = useMemo(() => matchingTopics.slice(0, 100), [matchingTopics]);
  const catalogueBaseQuestions = useMemo(() => questions.filter((q) => {
    const topic = topicMap.get(String(q.topic_id));
    return (selectedSubject === "all" || String(topic?.subjectId) === String(selectedSubject)) && (!frequencyVerifyOnly || q.category === "pyq");
  }), [questions, topicMap, selectedSubject, frequencyVerifyOnly]);
  const knownTopicIds = useMemo(() => topicError ? null : new Set(topics.map((topic) => String(topic.id))), [topicError, topics]);
  const qualityResultUnavailable = loading || Boolean(questionLoadError) || Boolean(topicError && selectedSubject !== "all");
  const qualitySummary = useMemo(
    () => summarizeQuestionQuality(catalogueBaseQuestions, { knownTopicIds, knownQuestions: catalogueBaseQuestions }),
    [catalogueBaseQuestions, knownTopicIds],
  );
  const visibleQuestions = useMemo(() => catalogueBaseQuestions.filter((question) =>
    questionMatchesQualityFilter(question, qualityFilter, { knownTopicIds, knownQuestions: catalogueBaseQuestions }),
  ), [catalogueBaseQuestions, qualityFilter, knownTopicIds]);
  function chooseTopic(topic) {
    if (!topic) return;
    setForm((current) => ({ ...current, topic_id: String(topic.id) }));
    setTopicSearch("");
    setTopicPickerOpen(false);
    setActiveTopicIndex(0);
  }
  function resetEditor() { setEditingId(null); setForm({ ...EMPTY }); setOptions(EMPTY_OPTIONS.map((o) => ({ ...o }))); setMatrixText(JSON.stringify(EMPTY_MATRIX, null, 2)); setImageFile(null); setCurrentImageUrl(""); setTopicSearch(""); setTopicPickerOpen(false); setActiveTopicIndex(0); }
  function editQuestion(q) {
    setEditingId(q.id); setCurrentImageUrl(q.image_url || ""); setForm({ ...EMPTY, topic_id: q.topic_id == null ? "" : String(q.topic_id), exam_year: q.exam_year == null ? "" : String(q.exam_year), exam_type: q.exam_type || "", question_no: q.question_no ?? "", paper_code: q.paper_code || "", question_text: q.question_text || "", marks: q.marks == null ? "" : String(q.marks), category: q.category || "", college: q.college || "", image: q.image || "", question_type: q.question_type || "descriptive", answer_text: q.answer_text || "", solution_text: q.solution_text || "" });
    setOptions(q.options?.length ? q.options.map((o) => ({ ...o })) : EMPTY_OPTIONS.map((o) => ({ ...o })));
    const nextMatrix = Array.isArray(q.matrix_data) ? q.matrix_data : EMPTY_MATRIX; setMatrixText(JSON.stringify(nextMatrix, null, 2)); setImageFile(null); setTopicSearch(""); setTopicPickerOpen(false); setActiveTopicIndex(0); setShowEditor(true); setError(""); setNotice("");
  }
  async function uploadImage(file) { if (!file) return form.image || null; const body = new FormData(); body.append("file", file); const result = await questionBankApi.uploadImage(body); return result.filename; }
  async function submitQuestion(event) {
    event.preventDefault(); setBusy(true); setError(""); setNotice("");
    try {
      if (topicError) throw new Error("The canonical topic list is not current. Refresh topic data before saving this question.");
      let matrixData = null;
      if (form.question_type === "matrix") {
        matrixData = JSON.parse(matrixText);
        if (!Array.isArray(matrixData) || matrixData.length === 0 || matrixData.some((row) => !Array.isArray(row) || row.length === 0)) {
          throw new Error("Matrix data must be a non-empty JSON array of rows.");
        }
        if (matrixData.some((row) => row.length !== matrixData[0].length)) {
          throw new Error("Every matrix row must have the same number of columns.");
        }
      }
      if (isChoice) {
        if (options.some((option) => !option.text.trim())) throw new Error("Complete every answer option before saving.");
        const correctCount = options.filter((option) => option.is_correct).length;
        if (form.question_type === "single_choice" && correctCount !== 1) throw new Error("Select exactly one correct option for a single-choice question.");
        if (form.question_type === "multiple_choice" && correctCount < 1) throw new Error("Select at least one correct option for a multiple-choice question.");
      }
      const payload = {
        topic_id: Number(form.topic_id), exam_year: Number(form.exam_year), exam_type: form.exam_type,
        question_no: String(form.question_no).trim(), paper_code: String(form.paper_code).trim() || null,
        question_text: String(form.question_text).trim(), marks: Number(form.marks), category: form.category,
        college: form.category === "practice" ? String(form.college).trim() : null, image: String(form.image).trim() || null,
        question_type: form.question_type,
        options: isChoice ? options.map((option) => ({ ...option, key: option.key.trim(), text: option.text.trim() })) : null,
        matrix_data: matrixData, answer_text: String(form.answer_text).trim() || null, solution_text: String(form.solution_text).trim() || null,
      };
      let successMessage;
      if (editingId) {
        if (imageFile) payload.image = await uploadImage(imageFile);
        await questionBankApi.updateQuestion(editingId, payload);
        successMessage = `Question #${editingId} updated.`;
      } else {
        if (imageFile) payload.image = null;
        const created = await questionBankApi.createQuestion(payload);
        if (imageFile) {
          try {
            await questionBankApi.updateQuestion(created.id, { image: await uploadImage(imageFile) });
          } catch (imageError) {
            if (created?.id != null) {
              setEditingId(created.id);
              setNotice(`Question #${created.id} was created. Its image could not be attached yet; the editor remains open so you can retry without creating a duplicate.`);
              setError(imageError.message || "The question was created, but its image could not be attached.");
              return;
            }
            throw new Error("The question may have been created, but the server did not return its ID and the image could not be attached. Check the catalogue before retrying to avoid a duplicate.", { cause: imageError });
          }
        }
        successMessage = `Question #${created.id ?? "record"} created.`;
      }
      resetEditor(); setShowEditor(false); setNotice(successMessage);
      try {
        await loadQuestions(debouncedSearch);
      } catch {
        setNotice(`${successMessage} The write succeeded, but the catalogue could not be refreshed. Use the catalogue retry action before relying on its displayed results.`);
      }
    } catch (e) { setError(e.message || "Could not save the question."); }
    finally { setBusy(false); }
  }
  async function removeQuestion(q) { if (!window.confirm(`Delete question #${q.id}? This cannot be undone.`)) return; await mutate(() => questionBankApi.deleteQuestion(q.id), `Question #${q.id} deleted.`); }
  async function toggleFlag(q, key) {
    const current = Boolean(q[key]); const next = !current;
    const label = key === "frequency_verified" ? "paper identity and topic mapping" : key === "answer_verified" ? "answer" : "solution";
    if (next && !window.confirm(`Verify the ${label} for question #${q.id}? This records an administrative attestation that it has been checked.`)) return;
    await mutate(() => key === "frequency_verified" ? questionBankApi.updateQuestionFrequencyVerification(q.id, { frequency_verified: next }) : questionBankApi.updateQuestionVerification(q.id, { answer_verified: key === "answer_verified" ? next : Boolean(q.answer_verified), solution_verified: key === "solution_verified" ? next : Boolean(q.solution_verified) }), `${label[0].toUpperCase()}${label.slice(1)} verification updated.`);
  }
  async function togglePublic(q) { const next = !q.is_public; if (!window.confirm(`${next ? "Mark" : "Restrict"} question #${q.id} ${next ? "public" : "from public access"}? Anonymous visibility also requires a published public syllabus version.`)) return; await mutate(() => questionBankApi.updateQuestion(q.id, { is_public: next }), next ? "Question marked public; syllabus visibility rules still apply." : "Question restricted."); }
  async function mutate(action, message) {
    setBusy(true); setError(""); setNotice("");
    try {
      await action();
      setNotice(message);
      try { await loadQuestions(debouncedSearch); }
      catch { setNotice(`${message} The change was saved, but the catalogue could not be refreshed. Retry the catalogue request before relying on its displayed results.`); }
    } catch (e) { setError(e.message || "Operation failed."); }
    finally { setBusy(false); }
  }
  async function importCsv(event) {
    event.preventDefault(); if (!csvFile) return;
    setCsvBusy(true); setError(""); setNotice("");
    try {
      const body = new FormData(); body.append("file", csvFile);
      const result = await questionBankApi.importCsv(body);
      const report = `CSV processed: ${result.created} created, ${result.duplicates} duplicates skipped, ${result.errors.length} row error(s).`;
      setNotice(report);
      if (result.errors.length) setError(result.errors.slice(0, 8).map((item) => `Row ${item.row}: ${item.error}`).join("\n"));
      setCsvFile(null); event.currentTarget.reset();
      try { await loadQuestions(debouncedSearch); }
      catch { setNotice(`${report} Import processing completed, but the catalogue could not be refreshed. Retry catalogue loading to see the latest records.`); }
    } catch (e) { setError(e.message || "The CSV import could not be completed."); }
    finally { setCsvBusy(false); }
  }
  function setOption(i, key, value) { setOptions((rows) => rows.map((row, index) => index === i ? { ...row, [key]: value } : row)); }

  return <div className="fresh-workspace" data-workspace="question-authoring"><header className="fresh-page-head"><div className="fresh-heading-copy"><span className="fresh-overline">CONTENT OPERATIONS / AUTHORING</span><h1>Question bank<span className="fresh-heading-period">.</span></h1><p>Create and maintain structured question records. Verification and public visibility are separate attestations.</p></div><div className="fresh-page-actions"><QBButton onClick={reload} disabled={loading || busy}><RefreshCw size={15} /> Refresh</QBButton>{!showEditor && <button className="fresh-action fresh-action-solid" onClick={() => { resetEditor(); setShowEditor(true); }} disabled={Boolean(topicError)} title={topicError ? "Refresh canonical topic data before authoring" : undefined}><Plus size={15} /> New question</button>}</div></header>
    {error && <div className="fresh-message is-error" role="alert">{error}<button onClick={() => setError("")} aria-label="Dismiss error"><X size={14} /></button></div>}{topicError && <div className="fresh-message is-error" role="alert"><span>{topicError} The last confirmed topic list is retained for reference, but saves are paused until topic data refreshes.</span><QBButton onClick={() => void reload()} disabled={loading || busy}><RefreshCw size={14} /> Retry topic data</QBButton></div>}{notice && <div className="fresh-message is-success" role="status"><CheckCircle2 size={16} />{notice}<button onClick={() => setNotice("")}><X size={14} /></button></div>}
    {showEditor && <section ref={editorRef} id="question-editor" tabIndex={-1} aria-labelledby="question-editor-title" className="fresh-surface fresh-question-editor"><div className="fresh-section-title"><div><span className="fresh-overline">{editingId ? `EDIT / QUESTION ${editingId}` : "NEW RECORD"}</span><h2 id="question-editor-title">{editingId ? "Edit question" : "Author a question"}</h2><p>Attach the record to a canonical topic. Verified answers are managed separately.</p></div><button className="fresh-action fresh-action-quiet" onClick={() => { resetEditor(); setShowEditor(false); }}><X size={15} /> Close</button></div><form className="fresh-admin-form fresh-question-editor-form" onSubmit={submitQuestion}>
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
      <div className="fresh-question-primary-grid"><section className="fresh-question-prompt-panel"><div className="fresh-question-form-heading"><span className="fresh-question-step">01</span><div><h3>Question prompt</h3><p>Keep the wording faithful to the source paper.</p></div></div><QBField label="Question text" hint="MathJax preview supports inline $…$ or \(…\) and display $$…$$ or \[…\]. Keep the original wording and delimiters from the source paper."><textarea data-editor-initial-focus="question" name="question_text" value={form.question_text} onChange={(e) => setForm((s) => ({ ...s, question_text: e.target.value }))} required rows={7} maxLength={24000} placeholder="Enter the complete question, including any LaTeX delimiters…" /></QBField></section><section className="fresh-question-properties-panel"><div className="fresh-question-form-heading"><span className="fresh-question-step">02</span><div><h3>Classification</h3><p>Tell AcadBud how this question should be handled.</p></div></div><div className="fresh-form-stack"><QBField label="Category"><select value={form.category} onChange={(e) => setForm((s) => ({ ...s, category: e.target.value, college: e.target.value === "pyq" ? "" : s.college }))} required><option value="" disabled>Select question category</option><option value="pyq">Official PYQ</option><option value="practice">Practice</option></select></QBField>{form.category === "practice" && <QBField label="College"><input value={form.college} onChange={(e) => setForm((s) => ({ ...s, college: e.target.value }))} required /></QBField>}<QBField label="Question type"><select value={form.question_type} onChange={(e) => setForm((s) => ({ ...s, question_type: e.target.value }))}><option value="descriptive">Descriptive</option><option value="single_choice">Single choice</option><option value="multiple_choice">Multiple choice</option><option value="matrix">Matrix</option></select></QBField><QBField label="Figure (optional)"><input type="file" accept="image/*" onChange={(e) => setImageFile(e.target.files?.[0] || null)} /><small>Image is uploaded separately and then attached to the question.</small></QBField></div></section></div>
      <section className="fresh-question-metadata-panel"><div className="fresh-question-form-heading"><span className="fresh-question-step">03</span><div><h3>Exam details & provenance</h3><p>Use only verified paper information. Leave nothing inferred.</p></div></div><div className="fresh-admin-form five-col"><QBField label="Exam year"><input type="number" min="1990" max="2100" value={form.exam_year} onChange={(e) => setForm((s) => ({ ...s, exam_year: e.target.value }))} required /></QBField><QBField label="Exam type"><select value={form.exam_type} onChange={(e) => setForm((s) => ({ ...s, exam_type: e.target.value }))} required><option value="" disabled>Select verified type</option><option value="end-sem">End-sem</option><option value="mid-sem">Mid-sem</option><option value="quiz">Quiz</option><option value="class-test">Class test</option></select></QBField><QBField label="Question number"><input value={form.question_no} onChange={(e) => setForm((s) => ({ ...s, question_no: e.target.value }))} required /></QBField><QBField label="Marks"><input type="number" min="0" max="100" value={form.marks} onChange={(e) => setForm((s) => ({ ...s, marks: e.target.value }))} required /></QBField><QBField label="Paper code"><input value={form.paper_code} onChange={(e) => setForm((s) => ({ ...s, paper_code: e.target.value }))} /></QBField></div></section>
      {isChoice && <div className="fresh-option-editor"><div className="fresh-section-title"><div><h3>Answer options</h3><p>Mark the correct option(s) in the structured question data.</p></div></div>{options.map((option, i) => <div className="fresh-option-row" key={option.key}><b>{option.key}</b><input value={option.text} onChange={(e) => setOption(i, "text", e.target.value)} required aria-label={`Option ${option.key} text`} /><label><input type="checkbox" checked={Boolean(option.is_correct)} onChange={(e) => setOption(i, "is_correct", e.target.checked)} /> Correct</label></div>)}</div>}
      {form.question_type === "matrix" && <QBField label="Matrix data (JSON array of rows)"><textarea rows={5} value={matrixText} onChange={(e) => setMatrixText(e.target.value)} required /><small>Example: [["A", "B"], ["1", "2"]]. Invalid JSON is rejected before saving.</small></QBField>}
      <section className="fresh-question-answer-panel"><div className="fresh-question-form-heading"><span className="fresh-question-step">04</span><div><h3>Answer & solution</h3><p>These stay drafts until an authorized reviewer verifies them.</p></div></div><div className="fresh-admin-form two-col fresh-question-answer-grid"><QBField label="Answer text (draft until verified)"><textarea rows={4} value={form.answer_text} onChange={(e) => setForm((s) => ({ ...s, answer_text: e.target.value }))} /></QBField><QBField label="Solution text (draft until verified)"><textarea rows={4} value={form.solution_text} onChange={(e) => setForm((s) => ({ ...s, solution_text: e.target.value }))} /></QBField></div></section><FreshQuestionPreview form={form} options={options} matrixText={matrixText} selectedTopic={selectedTopic} imageSrc={imagePreviewSrc} /><div className="fresh-form-actions"><button className="fresh-action fresh-action-solid" type="submit" disabled={busy || topicLoading || Boolean(topicError) || !form.topic_id || !form.question_text.trim()}>{busy ? "Saving…" : <><Check size={15} /> {editingId ? "Save changes" : "Create question"}</>}</button><QBButton type="button" onClick={() => { resetEditor(); setShowEditor(false); }}>Cancel</QBButton></div>
    </form></section>}
    <details className="fresh-surface fresh-csv-disclosure"><summary><span><FileSpreadsheet size={18} /><b>Bulk import questions from CSV</b><small>Validated by the existing import API; duplicates are skipped and row errors are returned.</small></span><Upload size={16} /></summary><form className="fresh-csv-form" onSubmit={importCsv}><QBField label="CSV file"><input type="file" accept=".csv,text/csv" onChange={(e) => setCsvFile(e.target.files?.[0] || null)} required /></QBField><p>Required columns: subject_code, topic_code, exam_year, exam_type, question_no, question_text, marks. Optional JSON columns must contain valid arrays.</p><button className="fresh-action fresh-action-solid" disabled={csvBusy || !csvFile}>{csvBusy ? "Importing…" : <><Upload size={14} /> Import CSV</>}</button></form></details>
    <section className="fresh-surface fresh-quality-workspace" aria-labelledby="fresh-quality-workspace-title">
      <div className="fresh-quality-workspace-head">
        <div>
          <span className="fresh-overline">CONTENT STEWARDSHIP / QUALITY REVIEW</span>
          <h2 id="fresh-quality-workspace-title">Question quality</h2>
          <p>Non-destructive checks flag records for human review. They never change verification or publication status.</p>
        </div>
        <div className="fresh-quality-summary-total" aria-live="polite">
          <strong>{qualityResultUnavailable ? "—" : qualitySummary.recordsWithIssues}</strong>
          <span>records to review</span>
        </div>
      </div>
      <div className="fresh-quality-summary-metrics">
        <div><span>Loaded records</span><strong>{qualityResultUnavailable ? "—" : qualitySummary.totalRecords}</strong></div>
        <div><span>Possible issues</span><strong>{qualityResultUnavailable ? "—" : qualitySummary.totalIssues}</strong></div>
        <div><span>No flagged issues</span><strong>{qualityResultUnavailable ? "—" : qualitySummary.cleanRecords}</strong></div>
      </div>
      <div className="fresh-quality-filter-row" role="group" aria-label="Filter question records by quality issue">
        {QUALITY_FILTERS.map((filter) => (
          <button key={filter.value} type="button" className={qualityFilter === filter.value ? "active" : ""} aria-pressed={qualityFilter === filter.value} onClick={() => setQualityFilter(filter.value)}>
            <span>{filter.label}</span><strong>{qualityResultUnavailable ? "—" : filter.count(qualitySummary)}</strong>
          </button>
        ))}
      </div>
      <p className="fresh-quality-scope-note">Counts describe the current loaded search result (up to 100 records per request), not the entire catalogue. Search or change subjects to inspect other records. Warnings are heuristic prompts, not proof that a record is wrong.</p>
    </section>
    <section className="fresh-surface fresh-question-catalogue"><div className="fresh-section-title"><div><span className="fresh-overline">CATALOGUE / RECORDS</span><h2>Questions{qualityFilter !== "all" ? ` · ${QUALITY_FILTERS.find((filter) => filter.value === qualityFilter)?.label || "Filtered"}` : ""}</h2><p>Only verified metadata is labelled as verified. Missing frequency data is not treated as zero.</p></div><span className="fresh-record-total">{loading || questionLoadError || (topicError && selectedSubject !== "all") ? "—" : visibleQuestions.length}<small>{loading ? "loading" : questionLoadError || (topicError && selectedSubject !== "all") ? "unavailable" : "records"}</small></span></div><div className="fresh-question-catalogue-controls"><label className="fresh-search"><Search size={16} /><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search question text" /></label><QBField label="Subject"><select value={selectedSubject} onChange={(e) => setSelectedSubject(e.target.value)}><option value="all">All subjects</option>{subjects.map((s) => <option value={s.id} key={s.id}>{s.code} · {s.name}</option>)}</select></QBField><label className="fresh-check-filter"><input type="checkbox" checked={frequencyVerifyOnly} onChange={(e) => setFrequencyVerifyOnly(e.target.checked)} /> Official PYQs only</label></div>{loading ? <div className="fresh-loading-panel" role="status" aria-live="polite"><div className="fresh-loading-lines" aria-hidden="true"><span /><span /><span /><span /></div><p>Loading question records…</p></div> : questionLoadError ? <div className="fresh-empty is-unavailable" role="alert"><span className="fresh-empty-mark"><ShieldCheck size={20} /></span><div><h3>Question records unavailable</h3><p>{questionLoadError} Previous results are hidden until this request succeeds, so they are not confused with the current search.</p><QBButton onClick={() => void reload()} disabled={busy}>Try again <RefreshCw size={14} /></QBButton></div></div> : topicError && selectedSubject !== "all" ? <div className="fresh-empty is-unavailable" role="alert"><span className="fresh-empty-mark"><ShieldCheck size={20} /></span><div><h3>Subject filter unavailable</h3><p>Topic mapping could not be refreshed, so results cannot be reliably assigned to the selected subject. Choose “All subjects” or retry topic data.</p><QBButton onClick={() => void reload()} disabled={busy}>Retry topic data <RefreshCw size={14} /></QBButton></div></div> : visibleQuestions.length ? <div className="fresh-question-records">{visibleQuestions.map((q) => { const topic = topicMap.get(String(q.topic_id)); const qualityWarnings = getQuestionQualityWarnings(q, { knownTopicIds, knownQuestions: catalogueBaseQuestions }); return <article className="fresh-question-record" key={q.id}><div className="fresh-question-record-id">#{q.id}<span>{q.question_no || "Q"}</span></div><div className="fresh-question-record-copy"><div className="fresh-question-meta-line"><QBTag>{q.exam_year || "Year n/a"}</QBTag><span>{q.exam_type}</span>{q.paper_code && <span>{q.paper_code}</span>}<span>{q.marks ?? "—"} marks</span></div><MathContent as="div" className="fresh-question-catalogue-prompt">{q.question_text || "Question text unavailable."}</MathContent><small>{topic ? `${topic.subjectCode} · ${topic.unit} · ${topic.name}` : `Topic #${q.topic_id}`}</small>{(q.options?.length > 0 || q.matrix_data?.length > 0 || q.image || q.image_url) && <details className="fresh-question-record-preview"><summary>Open formatted question preview</summary><div className="fresh-question-record-preview-body">{q.options?.length > 0 && <ol className="fresh-question-preview-options" type="A">{q.options.map((option, index) => <li key={option.key || index}><b>{option.key || String.fromCharCode(65 + index)}.</b><MathContent>{option.text ?? String(option)}</MathContent></li>)}</ol>}{Array.isArray(q.matrix_data) && q.matrix_data.length > 0 && <div className="fresh-question-preview-matrix-wrap"><table className="fresh-question-preview-matrix"><tbody>{q.matrix_data.map((row, rowIndex) => <tr key={rowIndex}>{(Array.isArray(row) ? row : []).map((cell, cellIndex) => <td key={cellIndex}><MathContent>{String(cell ?? "")}</MathContent></td>)}</tr>)}</tbody></table></div>}{(q.image_url || q.image) && <img className="fresh-question-preview-image" src={q.image_url ? (String(q.image_url).startsWith("http") ? q.image_url : `${API}${q.image_url}`) : (String(q.image).startsWith("http") ? q.image : String(q.image).startsWith("/") ? `${API}${q.image}` : `${API}/uploads/${encodeURIComponent(q.image)}`)} alt="Question figure" />}</div></details>}<div className="fresh-quality-flags"><QBTag tone={q.answer_verified ? "sage" : "default"}>Answer {q.answer_verified ? "verified" : "unverified"}</QBTag><QBTag tone={q.solution_verified ? "sage" : "default"}>Solution {q.solution_verified ? "verified" : "unverified"}</QBTag>{q.category === "pyq" && <QBTag tone={q.frequency_verified ? "sage" : "clay"}>Frequency {q.frequency_verified ? "verified" : "unverified"}</QBTag>}{isAdmin && <QBTag tone={q.is_public ? "sage" : "default"}>{q.is_public ? "Public flag on" : "Restricted"}</QBTag>}</div>{qualityWarnings.length > 0 && <details className="fresh-question-quality-details"><summary><span className="fresh-quality-warning-count">{qualityWarnings.length}</span> Quality checks <span>{qualityWarnings.length === 1 ? "possible issue" : "possible issues"}</span></summary><ul>{qualityWarnings.map((warning) => <li key={warning}>{warning}</li>)}</ul><small>Heuristic checks only. Review the source record before changing metadata or verification status.</small></details>}</div><div className="fresh-question-record-actions"><QBButton onClick={() => editQuestion(q)} disabled={busy}><Pencil size={14} /> Edit</QBButton>{isAdmin && <><QBButton onClick={() => toggleFlag(q, "answer_verified")} disabled={busy}>{q.answer_verified ? "Unverify answer" : "Verify answer"}</QBButton><QBButton onClick={() => toggleFlag(q, "solution_verified")} disabled={busy}>{q.solution_verified ? "Unverify solution" : "Verify solution"}</QBButton>{q.category === "pyq" && <QBButton onClick={() => toggleFlag(q, "frequency_verified")} disabled={busy}><ClipboardCheck size={14} /> {q.frequency_verified ? "Unverify frequency" : "Verify frequency"}</QBButton>}<QBButton onClick={() => togglePublic(q)} disabled={busy}>{q.is_public ? "Restrict" : "Mark public"}</QBButton></>}<button className="fresh-action fresh-action-danger" onClick={() => removeQuestion(q)} disabled={busy} title="Delete question"><Trash2 size={14} /></button></div></article>; })}</div> : <div className="fresh-admin-empty">{qualityFilter !== "all" ? "No loaded records match this quality filter. Choose another issue type or show all loaded records." : "No questions match this search or subject."}{qualityFilter !== "all" && <QBButton onClick={() => setQualityFilter("all")}>Show all loaded</QBButton>}</div>}</section>
    <p className="fresh-admin-footnote"><ShieldCheck size={14} /> Public flags do not bypass published syllabus visibility rules. Answer keys remain separate from normal question-list responses.</p>
  </div>;
}
