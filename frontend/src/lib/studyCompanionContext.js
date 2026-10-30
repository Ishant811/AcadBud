export const STUDY_REQUEST_MAX_LENGTH = 12000;

function text(value) {
  return String(value ?? "").trim();
}

function returnTo(page, query = {}) {
  return { page, query: { ...query } };
}

export function createTopicStudyContext({ subject, unitTitle, topic, initialInstruction } = {}) {
  const subjectName = text(subject?.name) || "Subject not specified";
  const unit = text(unitTitle || topic?.unit_title || topic?.unitTitle) || "Unit not specified";
  const topicName = text(topic?.name) || "Topic not specified";
  const summary = text(topic?.description || topic?.summary || topic?.overview);
  const subjectId = subject?.id ?? topic?.subject_id ?? topic?.subjectId ?? null;
  const topicId = topic?.id ?? null;
  const material = [
    "Source: AcadBud Syllabus Studio (official syllabus metadata supplied by the app).",
    `Subject: ${subjectName}`,
    `Unit: ${unit}`,
    `Topic: ${topicName}`,
    `Topic code: ${text(topic?.code) || "Not provided"}`,
    `Official summary: ${summary || "No official topic summary is available."}`,
    "Use the syllabus details as supplied. Any explanation beyond them is general study guidance, not a change to official requirements.",
  ].join("\n");

  return {
    kind: "topic",
    title: topicName,
    sourcePage: "Syllabus Studio",
    subtitle: `${subjectName} · ${unit}`,
    subjectName,
    unitTitle: unit,
    topicName,
    topicId,
    material,
    initialInstruction: text(initialInstruction) || "Explain this topic clearly, identify its key concepts, and suggest a focused revision outline. Distinguish general explanation from official syllabus wording.",
    returnTo: returnTo("subjects", { subject_id: subjectId, topic_id: topicId }),
  };
}

export function createQuestionStudyContext({
  question,
  subjectName,
  topicName,
  unitTitle,
  sourcePage = "Question Lab",
  returnPage = "papers",
  returnQuery = {},
  initialInstruction,
} = {}) {
  const q = question || {};
  const title = text(q.question_no) ? `Question ${text(q.question_no)}` : `Question #${q.id ?? "saved"}`;
  const subject = text(subjectName) || "Subject not specified";
  const topic = text(topicName) || "Topic not specified";
  const unit = text(unitTitle);
  const options = Array.isArray(q.options)
    ? q.options.map((option, index) => {
      const key = text(option?.key || option?.option_key) || String.fromCharCode(65 + index);
      return `${key}. ${text(option?.text ?? (typeof option === "string" ? option : ""))}`;
    }).filter((line) => !line.endsWith(". "))
    : [];
  const matrix = Array.isArray(q.matrix_data)
    ? q.matrix_data.map((row) => Array.isArray(row) ? row.map((cell) => String(cell ?? "")).join(" | ") : "").join("\n")
    : "";
  const material = [
    `Source: ${sourcePage} (question context supplied by AcadBud).`,
    `Subject: ${subject}`,
    ...(unit ? [`Unit: ${unit}`] : []),
    `Topic: ${topic}`,
    `Question ID: ${q.id ?? "Not provided"}`,
    `Question type: ${text(q.question_type) || "Not specified"}`,
    ...(q.exam_year != null ? [`Exam year: ${q.exam_year}`] : []),
    ...(text(q.exam_type) ? [`Exam type: ${text(q.exam_type)}`] : []),
    ...(text(q.paper_code) ? [`Paper code: ${text(q.paper_code)}`] : []),
    `Question prompt:\n${text(q.question_text) || "Question text unavailable."}`,
    ...(options.length ? [`Options (correctness is intentionally not included):\n${options.join("\n")}`] : []),
    ...(matrix ? [`Matrix data:\n${matrix}`] : []),
    "No answer key or solution is included in this context. Explain concepts without claiming an answer is official unless it is separately verified by AcadBud.",
  ].join("\n\n");
  return {
    kind: "question",
    title,
    sourcePage,
    subtitle: [subject, topic, q.exam_year ? String(q.exam_year) : ""].filter(Boolean).join(" · "),
    subjectName: subject,
    topicName: topic,
    topicId: q.topic_id ?? null,
    questionId: q.id ?? null,
    material,
    initialInstruction: text(initialInstruction) || "Explain the core concepts and a step-by-step approach to solving this question. Do not claim an answer is official unless AcadBud has separately verified it.",
    returnTo: returnTo(returnPage, returnQuery),
  };
}

export function composeStudyRequest(context, instructions, maxLength = STUDY_REQUEST_MAX_LENGTH) {
  const request = text(instructions);
  if (!request) throw new Error("Add an instruction or question for Study Companion before generating a response.");
  const source = text(context?.material);
  const content = source
    ? `Source material from ${text(context?.sourcePage) || "AcadBud"}:\n\n${source}\n\nStudent request:\n${request}`
    : request;
  if (content.length > maxLength) {
    throw new Error(`This request is ${content.length.toLocaleString()} characters, exceeding the ${maxLength.toLocaleString()}-character AI limit. Shorten the instruction or remove the attached context.`);
  }
  return content;
}

export function getStudyRequestLength(context, instructions) {
  const request = text(instructions);
  const source = text(context?.material);
  return source ? `Source material from ${text(context?.sourcePage) || "AcadBud"}:\n\n${source}\n\nStudent request:\n${request}`.length : request.length;
}

export function snapshotStudyContext(context) {
  if (!context) return null;
  return {
    kind: context.kind || "source",
    title: text(context.title) || "Study context",
    sourcePage: text(context.sourcePage) || "AcadBud",
    subtitle: text(context.subtitle),
    returnTo: context.returnTo ? returnTo(context.returnTo.page, context.returnTo.query) : null,
  };
}
