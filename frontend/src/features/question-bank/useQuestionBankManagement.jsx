import { confirmAction } from "@/lib/confirmAction.js";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { API } from "@/lib/config.js";

import { filterCanonicalTopics } from "@/features/question-bank/topicSearch.js";
import { questionMatchesQualityFilter, summarizeQuestionQuality } from "@/features/question-bank/questionQuality.js";

import { EMPTY, EMPTY_OPTIONS, EMPTY_MATRIX } from "@/features/question-bank/questionBankData.js";

export function useQuestionBankManagement(w) {
const workspace = w;
const { questionBankApi, subjects = [], context } = workspace;
const isAdmin = Boolean(context?.is_platform_admin);
const [topics, setTopics] = useState([]);
const [questions, setQuestions] = useState([]);
const [search, setSearch] = useState("");
const [debouncedSearch, setDebouncedSearch] = useState("");
const debouncedSearchRef = useRef("");
const questionRequestRef = useRef(0);
const [topicSearch, setTopicSearch] = useState("");
const [topicPickerOpen, setTopicPickerOpen] = useState(false);
const [activeTopicIndex, setActiveTopicIndex] = useState(0);
const [selectedSubject, setSelectedSubject] = useState("all");
const [studioSection, setStudioSection] = useState("papers");
const [cursor, setCursor] = useState({scope:"",offset:0});
const [more, setMore] = useState(false);
const [showEditor, setShowEditor] = useState(false);
const [editingId, setEditingId] = useState(null);
const editorRef = useRef(null);
const [form, setForm] = useState(EMPTY);
const [options, setOptions] = useState(EMPTY_OPTIONS);
const [matrixText, setMatrixText] = useState(JSON.stringify(EMPTY_MATRIX, null, 2));
const [imageFile, setImageFile] = useState(null);
const [imagePreviewUrl, setImagePreviewUrl] = useState("");
const [currentImageUrl, setCurrentImageUrl] = useState("");
const [loading, setLoading] = useState(true);
const [topicLoading, setTopicLoading] = useState(true);
const [busy, setBusy] = useState(false);
const [error, setError] = useState("");
const [questionLoadError, setQuestionLoadError] = useState("");
const [topicError, setTopicError] = useState("");
const [notice, setNoticeState] = useState("");
const [noticePersistent, setNoticePersistent] = useState(false);
function setNotice(message, persistent = false) { setNoticePersistent(persistent); if (message && !persistent && workspace.setNotice) { setNoticeState(""); workspace.setNotice(message); } else setNoticeState(message); }
const [frequencyVerifyOnly, setFrequencyVerifyOnly] = useState(false);
const [qualityFilter, setQualityFilter] = useState("all");
const libraryScope = JSON.stringify([selectedSubject, debouncedSearch, frequencyVerifyOnly]);
const libraryOffset = cursor.scope === libraryScope ? cursor.offset : 0;
const topicRequestRef = useRef(0);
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
    if (!["library", "quality"].includes(studioSection)) {
      setLoading(false);
      return [];
    }
    setLoading(true);
    setQuestionLoadError("");
    try {
      const params = new URLSearchParams({ limit: "100" });
      if (query.trim()) params.set("search", query.trim());
      if (selectedSubject !== "all") params.set("subject_id", selectedSubject);
      if (frequencyVerifyOnly) params.set("category", "pyq");
      const list = [];
      const qualityReview = studioSection === "quality";
      if (!qualityReview) params.set("limit", "101");
      for (let offset = qualityReview ? 0 : libraryOffset; requestId === questionRequestRef.current; offset += 100) {
        params.set("offset", String(offset));
        const page = await questionBankApi.listQuestions(params);
        if (!qualityReview) {
          if (requestId === questionRequestRef.current) setMore(page.length > 100);
          list.push(...page.slice(0,100));
          break;
        }
        list.push(...page);
        if (page.length < 100) break;
      }
      if (requestId === questionRequestRef.current) setQuestions(list || []);
      return list || [];
    } catch (e) {
      if (requestId === questionRequestRef.current) setQuestionLoadError(e.message || "Could not load question records.");
      throw e;
    } finally {
      if (requestId === questionRequestRef.current) setLoading(false);
    }
  }, [questionBankApi, selectedSubject, frequencyVerifyOnly, studioSection, libraryOffset]);
const reload = useCallback(async (query = debouncedSearchRef.current) => {
    setError("");
    await Promise.allSettled([loadTopics(), loadQuestions(query)]);
  }, [loadQuestions, loadTopics]);
useEffect(() => { void loadTopics().catch(() => {}); }, [loadTopics]);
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
              setNotice(`Question #${created.id} was created. Its image could not be attached yet; the editor remains open so you can retry without creating a duplicate.`, true);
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
        setNotice(`${successMessage} The write succeeded, but the catalogue could not be refreshed. Use the catalogue retry action before relying on its displayed results.`, true);
      }
    } catch (e) { setError(e.message || "Could not save the question."); }
    finally { setBusy(false); }
  }
async function removeQuestion(q) { if (!await confirmAction(`Delete question #${q.id}? This cannot be undone.`)) return; await mutate(() => questionBankApi.deleteQuestion(q.id), `Question #${q.id} deleted.`); }
async function toggleFlag(q, key) {
    const current = Boolean(q[key]); const next = !current;
    const label = key === "frequency_verified" ? "paper identity and topic mapping" : key === "answer_verified" ? "answer" : "solution";
    if (next && !await confirmAction(`Verify the ${label} for question #${q.id}? This records an administrative attestation that it has been checked.`)) return;
    await mutate(() => key === "frequency_verified" ? questionBankApi.updateQuestionFrequencyVerification(q.id, { frequency_verified: next }) : questionBankApi.updateQuestionVerification(q.id, { answer_verified: key === "answer_verified" ? next : Boolean(q.answer_verified), solution_verified: key === "solution_verified" ? next : Boolean(q.solution_verified) }), `${label[0].toUpperCase()}${label.slice(1)} verification updated.`);
  }
async function togglePublic(q) { const next = !q.is_public; if (!await confirmAction(`${next ? "Mark" : "Restrict"} question #${q.id} ${next ? "public" : "from public access"}? Anonymous visibility also requires a published public syllabus version.`)) return; await mutate(() => questionBankApi.updateQuestion(q.id, { is_public: next }), next ? "Question marked public; syllabus visibility rules still apply." : "Question restricted."); }
async function mutate(action, message) {
    setBusy(true); setError(""); setNotice("");
    try {
      await action();
      setNotice(message);
      try { await loadQuestions(debouncedSearch); }
      catch { setNotice(`${message} The change was saved, but the catalogue could not be refreshed. Retry the catalogue request before relying on its displayed results.`, true); }
    } catch (e) { setError(e.message || "Operation failed."); }
    finally { setBusy(false); }
  }
function setOption(i, key, value) { setOptions((rows) => rows.map((row, index) => index === i ? { ...row, [key]: value } : row)); }
return {
  libraryOffset, more, changePage: (offset) => setCursor({scope:libraryScope,offset}),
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
  refreshQuestions: () => loadQuestions(debouncedSearch),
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
};
}
