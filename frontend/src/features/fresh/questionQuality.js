function asArray(value) {
  if (Array.isArray(value)) return value;
  if (typeof value !== "string" || !value.trim()) return [];
  try { const parsed = JSON.parse(value); return Array.isArray(parsed) ? parsed : []; }
  catch { return []; }
}

/** Source-based checks only; this helper never reads or returns answer contents. */
export function getQuestionQualityWarnings(question = {}, { knownTopicIds = null, knownQuestions = null } = {}) {
  const warnings = [];
  const category = String(question.category || "").toLowerCase();
  const type = String(question.question_type || "descriptive").toLowerCase();
  const text = String(question.question_text || "").trim();
  const options = asArray(question.options).filter((option) => option && typeof option === "object");
  const matrix = asArray(question.matrix_data);

  if (!text) warnings.push("Question text is missing.");
  const duplicateIds = (Array.isArray(knownQuestions) ? knownQuestions : [])
    .filter((other) => other && samePaperPrompt(question, other))
    .map((other) => other.id)
    .filter((id) => id != null);
  if (duplicateIds.length) warnings.push(`Possible duplicate record for the same paper/topic. Similar record IDs: ${[...new Set(duplicateIds)].join(", ")}.`);
  if (!(Number(question.topic_id) > 0)) warnings.push("No valid syllabus topic is linked.");
  else if (knownTopicIds instanceof Set && !knownTopicIds.has(String(question.topic_id))) warnings.push("The linked topic is missing from the successfully loaded canonical syllabus catalogue.");
  if (category === "pyq") {
    const missingIdentity = [];
    if (!Number.isInteger(Number(question.exam_year)) || Number(question.exam_year) < 1900) missingIdentity.push("exam year");
    if (!String(question.exam_type || "").trim()) missingIdentity.push("exam type");
    if (!String(question.question_no || "").trim()) missingIdentity.push("question number");
    if (missingIdentity.length) warnings.push(`Official paper metadata is incomplete: missing ${missingIdentity.join(", ")}.`);
  }
  if (["single_choice", "multiple_choice"].includes(type) && options.length < 2) {
    warnings.push("Choice question has fewer than two structured options.");
  }
  if (options.length) {
    const keys = options.map((option) => String(option.key ?? option.option_key ?? "").trim().toLocaleUpperCase());
    if (keys.some((key) => !key)) warnings.push("One or more options have no key.");
    const nonEmptyKeys = keys.filter(Boolean);
    if (new Set(nonEmptyKeys).size !== nonEmptyKeys.length) warnings.push("Option keys contain duplicates.");
    if (question.answer_verified && ["single_choice", "multiple_choice"].includes(type)
      && !options.some((option) => option.is_correct === true)) {
      warnings.push("Answer is marked verified, but no correct option is marked in the public structure.");
    }
  } else if (question.answer_verified && ["single_choice", "multiple_choice"].includes(type)) {
    warnings.push("Answer is marked verified, but structured options are unavailable.");
  }
  if (type === "matrix" && !matrix.length) warnings.push("Matrix question has no structured matrix data.");
  if (type === "matrix" && matrix.length) {
    const width = Array.isArray(matrix[0]) ? matrix[0].length : -1;
    if (width < 1 || matrix.some((row) => !Array.isArray(row) || row.length !== width)) {
      warnings.push("Matrix rows have inconsistent structure.");
    }
  }
  if (question.frequency_verified && category !== "pyq") warnings.push("Frequency is verified on a non-PYQ record.");
  return warnings;
}

const QUALITY_CATEGORY_LABELS = Object.freeze({
  mapping: "Topic mapping",
  metadata: "Paper metadata",
  structure: "Question structure",
  duplicates: "Possible duplicates",
  verification: "Verification",
});

function categoryForWarning(message) {
  if (/possible duplicate record/i.test(message)) return "duplicates";
  if (/topic/i.test(message)) return "mapping";
  if (/metadata is incomplete/i.test(message)) return "metadata";
  if (/verified|verification/i.test(message)) return "verification";
  return "structure";
}

function normalizePrompt(value) {
  return String(value ?? "").toLocaleLowerCase().replace(/\s+/g, " ").trim();
}

function samePaperPrompt(question, other) {
  const prompt = normalizePrompt(question?.question_text);
  if (!prompt || prompt.length < 18 || prompt !== normalizePrompt(other?.question_text)) return false;
  const same = (a, b) => String(a ?? "").trim().toLocaleLowerCase() === String(b ?? "").trim().toLocaleLowerCase();
  if (!(Number(question?.topic_id) > 0)
    || String(question.topic_id) !== String(other?.topic_id)
    || !same(question.category, other.category)
    || String(question.id ?? "") === String(other.id ?? "")) return false;

  // Official-PYQ duplicate hints require enough source identity to avoid
  // flagging repeated prompts across unrelated years or unspecified papers.
  if (String(question.category || "").toLowerCase() === "pyq") {
    const year = Number(question.exam_year);
    const otherYear = Number(other.exam_year);
    const examType = String(question.exam_type || "").trim();
    const otherExamType = String(other.exam_type || "").trim();
    const paperCode = String(question.paper_code || "").trim();
    const otherPaperCode = String(other.paper_code || "").trim();
    const questionNo = String(question.question_no || "").trim();
    const otherQuestionNo = String(other.question_no || "").trim();
    if (!Number.isInteger(year) || year < 1900 || !Number.isInteger(otherYear) || otherYear < 1900
      || !examType || !otherExamType || !same(examType, otherExamType)) return false;
    if (paperCode && otherPaperCode) return same(year, otherYear) && same(paperCode, otherPaperCode);
    if (questionNo && otherQuestionNo) return same(year, otherYear) && same(questionNo, otherQuestionNo);
    return false;
  }

  // For practice records, identical prompts on the same topic are a useful
  // non-destructive review hint.
  return String(question.category || "").toLowerCase() === "practice";
}

/** Adds filterable category metadata to the existing human-readable warnings. */
export function getQuestionQualityIssues(question = {}, options = {}) {
  const warnings = getQuestionQualityWarnings(question, options);
  return warnings.map((message, index) => ({
    id: `${categoryForWarning(message)}-${index}`,
    category: categoryForWarning(message),
    categoryLabel: QUALITY_CATEGORY_LABELS[categoryForWarning(message)],
    message,
    severity: "warning",
  }));
}

/** Counts the number of records with each kind of issue, not raw warning lines. */
export function summarizeQuestionQuality(questions = [], options = {}) {
  const records = Array.isArray(questions) ? questions : [];
  const issuesByRecord = records.map((question) => ({
    question,
    issues: getQuestionQualityIssues(question, options),
  }));
  const categoryRecords = Object.fromEntries(
    Object.keys(QUALITY_CATEGORY_LABELS).map((category) => [
      category,
      issuesByRecord.filter((record) => record.issues.some((issue) => issue.category === category)).length,
    ]),
  );
  const recordsWithIssues = issuesByRecord.filter((record) => record.issues.length > 0).length;
  return {
    totalRecords: records.length,
    recordsWithIssues,
    cleanRecords: records.length - recordsWithIssues,
    totalIssues: issuesByRecord.reduce((total, record) => total + record.issues.length, 0),
    categoryRecords,
  };
}

export function questionMatchesQualityFilter(question, filter = "all", options = {}) {
  if (filter === "all") return true;
  const issues = getQuestionQualityIssues(question, options);
  if (filter === "needs_review") return issues.length > 0;
  return issues.some((issue) => issue.category === filter);
}
