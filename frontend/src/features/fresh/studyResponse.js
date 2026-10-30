const INLINE_MARKDOWN_TOKEN = /(`[^`\n]+`|\*\*[\s\S]+?\*\*|__[\s\S]+?__|\*[^*\n]+\*|_[^_\n]+_|\\\([\s\S]+?\\\)|\\\[[\s\S]+?\\\]|\$\$[\s\S]+?\$\$|\$(?!\$)[^$\n]+\$)/g;

function startsBlock(lines, index) {
  const line = lines[index] || "";
  return /^\s*```/.test(line)
    || /^\s{0,3}#{1,3}\s+/.test(line)
    || /^\s{0,3}>/.test(line)
    || /^\s{0,3}(?:[-*+]\s+|\d+[.)]\s+)/.test(line)
    || /^\s{0,3}(?:---+|\*\*\*+)\s*$/.test(line)
    || /^\s{0,3}(?:\$\$|\\\[)\s*$/.test(line)
    || /^\s{0,3}\$\$[\s\S]+\$\$\s*$/.test(line)
    || /^\s{0,3}\\\[[\s\S]+\\\]\s*$/.test(line);
}

/** Split a conservative, HTML-free subset of Markdown into renderable blocks. */
export function parseStudyMarkdown(value) {
  const lines = String(value ?? "").replace(/\r\n?/g, "\n").split("\n");
  const blocks = [];
  let index = 0;

  while (index < lines.length) {
    const line = lines[index];
    if (!line.trim()) { index += 1; continue; }

    const fence = line.match(/^\s{0,3}```\s*([\w+-]*)\s*$/);
    if (fence) {
      index += 1;
      const content = [];
      while (index < lines.length && !/^\s{0,3}```\s*$/.test(lines[index])) {
        content.push(lines[index]);
        index += 1;
      }
      if (index < lines.length) index += 1;
      blocks.push({ type: "code", language: fence[1] || "", text: content.join("\n") });
      continue;
    }

    const displayMathStart = line.trim() === "$$" || line.trim() === "\\[";
    if (displayMathStart) {
      const close = line.trim() === "$$" ? "$$" : "\\]";
      const content = [];
      index += 1;
      while (index < lines.length && lines[index].trim() !== close) {
        content.push(lines[index]);
        index += 1;
      }
      if (index < lines.length) index += 1;
      blocks.push({ type: "math", text: `${close === "$$" ? "$$" : "\\["}${content.join("\n")}${close === "$$" ? "$$" : "\\]"}` });
      continue;
    }
    if (/^\s{0,3}\$\$[\s\S]+\$\$\s*$/.test(line) || /^\s{0,3}\\\[[\s\S]+\\\]\s*$/.test(line)) {
      blocks.push({ type: "math", text: line.trim() });
      index += 1;
      continue;
    }

    const heading = line.match(/^\s{0,3}(#{1,3})\s+(.+?)\s*#*\s*$/);
    if (heading) {
      blocks.push({ type: "heading", level: heading[1].length, text: heading[2] });
      index += 1;
      continue;
    }
    if (/^\s{0,3}(?:---+|\*\*\*+)\s*$/.test(line)) {
      blocks.push({ type: "divider" });
      index += 1;
      continue;
    }
    if (/^\s{0,3}>/.test(line)) {
      const quote = [];
      while (index < lines.length && /^\s{0,3}>/.test(lines[index])) {
        quote.push(lines[index].replace(/^\s{0,3}>\s?/, ""));
        index += 1;
      }
      blocks.push({ type: "quote", text: quote.join("\n") });
      continue;
    }

    const bullet = line.match(/^\s{0,3}([-*+])\s+(.+)$/);
    const ordered = line.match(/^\s{0,3}(\d+)[.)]\s+(.+)$/);
    if (bullet || ordered) {
      const isOrdered = Boolean(ordered);
      const items = [];
      while (index < lines.length) {
        const match = lines[index].match(isOrdered ? /^\s{0,3}\d+[.)]\s+(.+)$/ : /^\s{0,3}[-*+]\s+(.+)$/);
        if (!match) break;
        items.push(match[1]);
        index += 1;
      }
      blocks.push({ type: isOrdered ? "ordered-list" : "unordered-list", items });
      continue;
    }

    const paragraph = [line.trim()];
    index += 1;
    while (index < lines.length && lines[index].trim() && !startsBlock(lines, index)) {
      paragraph.push(lines[index].trim());
      index += 1;
    }
    blocks.push({ type: "paragraph", text: paragraph.join(" ") });
  }

  return blocks;
}

/** Tokenize inline Markdown without interpreting raw HTML. */
export function parseStudyInline(value) {
  const source = String(value ?? "");
  const tokens = [];
  let lastIndex = 0;
  for (const match of source.matchAll(INLINE_MARKDOWN_TOKEN)) {
    const start = match.index ?? 0;
    if (start > lastIndex) tokens.push({ type: "text", text: source.slice(lastIndex, start) });
    const raw = match[0];
    if (raw.startsWith("`") && raw.endsWith("`")) tokens.push({ type: "code", text: raw.slice(1, -1) });
    else if ((raw.startsWith("**") && raw.endsWith("**")) || (raw.startsWith("__") && raw.endsWith("__"))) tokens.push({ type: "strong", text: raw.slice(2, -2) });
    else if ((raw.startsWith("*") && raw.endsWith("*")) || (raw.startsWith("_") && raw.endsWith("_"))) tokens.push({ type: "emphasis", text: raw.slice(1, -1) });
    else tokens.push({ type: "math", text: raw });
    lastIndex = start + raw.length;
  }
  if (lastIndex < source.length) tokens.push({ type: "text", text: source.slice(lastIndex) });
  return tokens;
}

export function normalizeQuizResult(result) {
  if (!result || typeof result !== "object" || Array.isArray(result)) return null;
  const questions = Array.isArray(result.questions) ? result.questions : [];
  const answerKey = result.answer_key ?? result.answerKey ?? null;
  if (!questions.length && answerKey == null) return null;
  return { questions, answerKey };
}

export function studyResultToText(result) {
  if (typeof result === "string") return result;
  if (result == null) return "";
  try { return JSON.stringify(result, null, 2); }
  catch { return String(result); }
}

/** Copy only the question side of a quiz; answer keys have their own explicit reveal/copy action. */
export function studyQuizQuestionsForCopy(result) {
  const quiz = normalizeQuizResult(result);
  if (!quiz) return "Question list could not be parsed. Generate the quiz again.";
  const questions = quiz.questions.map((item, index) => {
    if (typeof item === "string") return `${index + 1}. ${item}`;
    const prompt = item?.question ?? item?.question_text ?? item?.prompt ?? item?.text ?? "Question text unavailable.";
    const options = Array.isArray(item?.options) ? item.options : Array.isArray(item?.choices) ? item.choices : [];
    return [`${index + 1}. ${String(prompt)}`, ...options.map((option, optionIndex) => {
      const label = String.fromCharCode(65 + optionIndex);
      const safeValue = typeof option === "string" ? option : option?.text ?? option?.label ?? option?.value ?? option?.key ?? option?.name ?? "Option";
      return `   ${label}. ${String(safeValue)}`;
    })].join("\n");
  });
  return questions.length ? questions.join("\n\n") : "No parsed questions available.";
}

export function studyAnswerKeyToText(answerKey) {
  if (typeof answerKey === "string") return answerKey;
  if (answerKey == null) return "";
  if (Array.isArray(answerKey)) return answerKey.map((answer, index) => `${index + 1}. ${typeof answer === "string" ? answer : studyResultToText(answer)}`).join("\n");
  if (typeof answerKey === "object") return Object.entries(answerKey).map(([question, answer]) => `${question}: ${typeof answer === "string" ? answer : studyResultToText(answer)}`).join("\n");
  return String(answerKey);
}
