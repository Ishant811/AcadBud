import { useCallback, useEffect, useMemo, useState } from "react";
import QuestionAuthoringForm from "../features/admin/components/QuestionAuthoringForm.jsx";
import QuestionBankList from "../features/admin/components/QuestionBankList.jsx";

const DEFAULT_OPTIONS = [
  { key: "A", text: "", is_correct: false },
  { key: "B", text: "", is_correct: false },
  { key: "C", text: "", is_correct: false },
  { key: "D", text: "", is_correct: false },
];
const EMPTY_FORM = {
  topic_id: "",
  exam_year: "",
  exam_type: "",
  question_no: "",
  paper_code: "",
  question_text: "",
  marks: "",
  category: "",
  college: "",
  image: "",
  question_type: "descriptive",
  answer_text: "",
  solution_text: "",
};
const EMPTY_MATRIX = [
  ["", ""],
  ["", ""],
];

export default function AdminQuestionBank({ questionBankApi, subjects, isPlatformAdmin = false }) {
  const [topics, setTopics] = useState([]);
  const [questions, setQuestions] = useState([]);
  const [search, setSearch] = useState("");
  const [form, setForm] = useState(EMPTY_FORM);
  const [topicSearch, setTopicSearch] = useState("");
  const [topicOpen, setTopicOpen] = useState(false);
  const [activeTopicIndex, setActiveTopicIndex] = useState(0);
  const [options, setOptions] = useState(DEFAULT_OPTIONS);
  const [matrixData, setMatrixData] = useState(EMPTY_MATRIX);
  const [editingId, setEditingId] = useState(null);
  const [imageFile, setImageFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [csvFile, setCsvFile] = useState(null);
  const [csvBusy, setCsvBusy] = useState(false);

  const loadTopics = useCallback(async () => {
    // Fetch the current canonical subject catalogue instead of relying only on
    // the parent page's possibly stale subjects prop. Draft publication status
    // is intentionally irrelevant to admin question authoring.
    const currentSubjects = typeof questionBankApi.listSubjects === "function"
      ? await questionBankApi.listSubjects()
      : subjects;
    const results = await Promise.allSettled(
      currentSubjects.map(async (subject) => {
        const syllabus = await questionBankApi.getSubjectSyllabus(subject.id);
        return (syllabus.units || []).flatMap((unit) =>
          (unit.topics || []).map((topic) => ({
            id: topic.id,
            name: topic.name,
            code: topic.code,
            unit: unit.title,
            subjectCode: subject.code,
            subjectName: subject.name,
          })),
        );
      }),
    );
    const failed = results.filter((result) => result.status === "rejected");
    const topics = results.flatMap((result) => result.status === "fulfilled" ? result.value : []);
    if (failed.length && topics.length === 0) {
      throw failed[0].reason;
    }
    return topics;
  }, [questionBankApi, subjects]);

  const refreshTopics = useCallback(async () => {
    try {
      const data = await loadTopics();
      setTopics(data);
      setError("");
    } catch (e) {
      setError(`Could not load canonical topics: ${e.message}`);
    }
  }, [loadTopics]);

  const loadQuestions = useCallback(async () => {
    const query = new URLSearchParams({ limit: "100" });
    if (search.trim()) query.set("search", search.trim());
    return questionBankApi.listQuestions(query);
  }, [questionBankApi, search]);

  useEffect(() => {
    let active = true;
    loadTopics()
      .then((data) => {
        if (active) setTopics(data);
      })
      .catch((e) => {
        if (active) setError(`Could not load canonical topics: ${e.message}`);
      });
    return () => {
      active = false;
    };
  }, [loadTopics]);
  useEffect(() => {
    let active = true;
    loadQuestions()
      .then((data) => {
        if (active) setQuestions(data);
      })
      .catch((e) => {
        if (active) setError(`Could not load questions: ${e.message}`);
      });
    return () => {
      active = false;
    };
  }, [loadQuestions]);

  const topicById = useMemo(
    () => new Map(topics.map((topic) => [String(topic.id), topic])),
    [topics],
  );
  const selectedTopic = topicById.get(String(form.topic_id));
  const visibleTopicOptions = useMemo(() => {
    const query = topicSearch.trim().toLocaleLowerCase();
    const matches = topics.filter((topic) =>
      `${topic.name} ${topic.code || ""} ${topic.unit || ""} ${topic.subjectCode || ""} ${topic.subjectName || ""}`
        .toLocaleLowerCase()
        .includes(query),
    );
    return { matches, shown: matches.slice(0, 60) };
  }, [topicSearch, topics]);
  const isChoice =
    form.question_type === "single_choice" ||
    form.question_type === "multiple_choice";
  function updateField(event) {
    const { name, value } = event.target;
    setForm((current) => ({
      ...current,
      [name]: value,
      ...(name === "category" && value === "pyq" ? { college: "" } : {}),
    }));
  }
  function startEdit(question) {
    setEditingId(question.id);
    setTopicSearch("");
    setTopicOpen(false);
    setForm({
      ...EMPTY_FORM,
      topic_id: String(question.topic_id),
      exam_year: question.exam_year == null ? "" : String(question.exam_year),
      exam_type: question.exam_type || "",
      question_no: question.question_no ?? "",
      paper_code: question.paper_code || "",
      question_text: question.question_text,
      marks: question.marks == null ? "" : String(question.marks),
      category: question.category || "",
      college: question.college || "",
      image: question.image || "",
      question_type: question.question_type || "descriptive",
      answer_text: question.answer_text || "",
      solution_text: question.solution_text || "",
    });
    setOptions(
      question.options?.length
        ? question.options.map((option) => ({ ...option }))
        : DEFAULT_OPTIONS.map((option) => ({ ...option })),
    );
    setMatrixData(
      question.matrix_data?.length
        ? question.matrix_data.map((row) => [...row])
        : EMPTY_MATRIX.map((row) => [...row]),
    );
    setImageFile(null);
    setError("");
    setNotice("");
  }
  function resetForm() {
    setEditingId(null);
    setTopicSearch("");
    setTopicOpen(false);
    setForm(EMPTY_FORM);
    setOptions(DEFAULT_OPTIONS.map((option) => ({ ...option })));
    setMatrixData(EMPTY_MATRIX.map((row) => [...row]));
    setImageFile(null);
  }
  function updateOption(index, key, value) {
    setOptions((current) =>
      current.map((option, i) =>
        i === index ? { ...option, [key]: value } : option,
      ),
    );
  }
  function updateMatrixCell(rowIndex, colIndex, value) {
    setMatrixData((current) =>
      current.map((row, r) =>
        row.map((cell, c) => (r === rowIndex && c === colIndex ? value : cell)),
      ),
    );
  }
  function addMatrixRow() {
    setMatrixData((current) => [
      ...current,
      Array(current[0]?.length || 2).fill(""),
    ]);
  }
  function addMatrixColumn() {
    setMatrixData((current) => current.map((row) => [...row, ""]));
  }
  function removeMatrixRow(index) {
    setMatrixData((current) =>
      current.length > 1 ? current.filter((_, i) => i !== index) : current,
    );
  }
  function removeMatrixColumn(index) {
    setMatrixData((current) =>
      current[0]?.length > 1
        ? current.map((row) => row.filter((_, i) => i !== index))
        : current,
    );
  }

  async function submitQuestion(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    const payload = {
      topic_id: Number(form.topic_id),
      exam_year: Number(form.exam_year),
      exam_type: form.exam_type,
      question_no: form.question_no.trim(),
      paper_code: form.paper_code.trim() || null,
      question_text: form.question_text.trim(),
      marks: Number(form.marks),
      category: form.category,
      college: form.category === "practice" ? form.college.trim() : null,
      image: form.image.trim() || null,
      question_type: form.question_type,
      options: isChoice
        ? options.map((option) => ({
            ...option,
            key: option.key.trim(),
            text: option.text.trim(),
          }))
        : null,
      matrix_data: form.question_type === "matrix" ? matrixData : null,
      answer_text: form.answer_text.trim() || null,
      solution_text: form.solution_text.trim() || null,
    };
    let createdQuestion = null;
    async function uploadSelectedImage() {
      const imageBody = new FormData();
      imageBody.append("file", imageFile);
      const uploaded = await questionBankApi.uploadImage(imageBody);
      return uploaded.filename;
    }
    try {
      if (editingId) {
        if (imageFile) payload.image = await uploadSelectedImage();
        await questionBankApi.updateQuestion(editingId, payload);
      } else {
        if (imageFile) payload.image = null;
        createdQuestion = await questionBankApi.createQuestion(payload);
        if (imageFile) {
          const imageName = await uploadSelectedImage();
          await questionBankApi.updateQuestion(createdQuestion.id, {
            image: imageName,
          });
        }
      }
      const wasEditing = Boolean(editingId);
      resetForm();
      setQuestions(await loadQuestions());
      setNotice(wasEditing ? "Question updated." : "Question created.");
    } catch (e) {
      if (createdQuestion) {
        setEditingId(createdQuestion.id);
        setForm((current) => ({ ...current, image: "" }));
      }
      setError(
        `${e.message}${createdQuestion ? " The question itself was saved; it is now open for editing so you can retry the image or other update." : ""}`,
      );
    } finally {
      setBusy(false);
    }
  }

  async function togglePublicVisibility(question) {
    const next = !question.is_public;
    const confirmText = next
      ? "Mark this question public? It will only be anonymously visible if its syllabus version is also public and published."
      : "Restrict this question from anonymous catalogue access?";
    if (!window.confirm(confirmText)) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await questionBankApi.updateQuestion(question.id, { is_public: next });
      setQuestions(await loadQuestions());
      setNotice(next
        ? "Question marked public. Anonymous access also requires its syllabus version to be public and published."
        : "Question restricted from anonymous catalogue access.");
    } catch (e) {
      setError(e.message || "Could not update question visibility.");
    } finally {
      setBusy(false);
    }
  }

  async function toggleVerification(question, field) {
    const next = {
      answer_verified: Boolean(question.answer_verified),
      solution_verified: Boolean(question.solution_verified),
    };
    next[field] = !next[field];
    if (next[field] && !window.confirm(`Verify the ${field === "answer_verified" ? "answer" : "solution"} for question #${question.id}? This is an administrative attestation that the content has been checked.`)) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await questionBankApi.updateQuestionVerification(question.id, next);
      setQuestions(await loadQuestions());
      setNotice(`${field === "answer_verified" ? "Answer" : "Solution"} verification updated.`);
    } catch (e) {
      setError(e.message || "Could not update verification status.");
    } finally {
      setBusy(false);
    }
  }

  async function toggleFrequencyVerification(question) {
    const next = !question.frequency_verified;
    if (next && !window.confirm(`Verify the paper identity and topic mapping for question #${question.id}? Only verified PYQs with a paper code are included in frequency data.`)) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await questionBankApi.updateQuestionFrequencyVerification(question.id, { frequency_verified: next });
      setQuestions(await loadQuestions());
      setNotice(next ? "PYQ frequency mapping verified." : "PYQ frequency mapping marked unverified.");
    } catch (e) {
      setError(e.message || "Could not update PYQ frequency verification.");
    } finally {
      setBusy(false);
    }
  }

  async function importCsv(event) {
    event.preventDefault();
    if (!csvFile) return;
    setCsvBusy(true);
    setError("");
    setNotice("");
    try {
      const body = new FormData();
      body.append("file", csvFile);
      const result = await questionBankApi.importCsv(body);
      setNotice(
        `CSV processed: ${result.created} created, ${result.duplicates} duplicates skipped, ${result.errors.length} row error(s).`,
      );
      if (result.errors.length)
        setError(
          result.errors
            .slice(0, 8)
            .map((item) => `Row ${item.row}: ${item.error}`)
            .join("\n"),
        );
      setCsvFile(null);
      await loadQuestions().then(setQuestions);
    } catch (e) {
      setError(e.message);
    } finally {
      setCsvBusy(false);
    }
  }

  async function deleteQuestion(question) {
    if (
      !window.confirm(`Delete question ${question.id}? This cannot be undone.`)
    )
      return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await questionBankApi.deleteQuestion(question.id);
      setQuestions(await loadQuestions());
      if (editingId === question.id) resetForm();
      setNotice(`Question ${question.id} deleted.`);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="question-admin-workspace">
      <div className="page-intro-row">
        <div>
          <span className="eyebrow">QUESTION AUTHORING</span>
          <h2>Question bank</h2>
          <p className="muted">
            Create structured PYQs and practice questions directly. CSV/PDF
            imports remain separate workflows.
          </p>
        </div>
      </div>
      {error && (
        <div className="alert alert-error" role="alert">
          {error}
        </div>
      )}
      {notice && (
        <div className="alert alert-success" role="status">
          {notice}
        </div>
      )}
      <details className="question-form-disclosure question-import-disclosure">
        <summary>Bulk import from CSV</summary>
        <form className="admin-invite-form" onSubmit={importCsv}>
          <h3>Import a question set</h3>
          <p className="form-hint">
            CSV remains supported for bulk question uploads. Required columns:
            subject_code, topic_code, exam_year, exam_type, question_no,
            question_text, marks. Optional columns: paper_code, category,
            college, image, question_type, options_json, matrix_data_json,
            answer_text, solution_text. JSON columns must contain valid JSON
            arrays.
          </p>
          <div className="form-grid">
            <label className="field-label field-span">
              CSV file
              <input
                type="file"
                accept=".csv,text/csv"
                onChange={(e) => setCsvFile(e.target.files?.[0] || null)}
                required
              />
            </label>
          </div>
          <button className="btn btn-quiet" disabled={csvBusy || !csvFile}>
            {csvBusy ? "Importing…" : "Import CSV"}
          </button>
        </form>
      </details>
      <QuestionAuthoringForm
        form={form}
        setForm={setForm}
        selectedTopic={selectedTopic}
        topics={topics}
        topicOpen={topicOpen}
        setTopicOpen={setTopicOpen}
        refreshTopics={refreshTopics}
        topicSearch={topicSearch}
        setTopicSearch={setTopicSearch}
        activeTopicIndex={activeTopicIndex}
        setActiveTopicIndex={setActiveTopicIndex}
        visibleTopicOptions={visibleTopicOptions}
        options={options}
        matrixData={matrixData}
        imageFile={imageFile}
        setImageFile={setImageFile}
        editingId={editingId}
        busy={busy}
        isChoice={isChoice}
        updateField={updateField}
        updateOption={updateOption}
        updateMatrixCell={updateMatrixCell}
        addMatrixRow={addMatrixRow}
        addMatrixColumn={addMatrixColumn}
        removeMatrixRow={removeMatrixRow}
        removeMatrixColumn={removeMatrixColumn}
        submitQuestion={submitQuestion}
        resetForm={resetForm}
      />
      <QuestionBankList
        questions={questions}
        search={search}
        setSearch={setSearch}
        topicById={topicById}
        startEdit={startEdit}
        deleteQuestion={deleteQuestion}
        busy={busy}
        isPlatformAdmin={isPlatformAdmin}
        onTogglePublic={togglePublicVisibility}
        onToggleVerification={toggleVerification}
        onToggleFrequencyVerification={toggleFrequencyVerification}
      />
    </section>
  );
}
