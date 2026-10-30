/** Canonical option key used by the public question payload and verified answer endpoint. */
export function optionKeyForQuestion(option, index) {
  const explicitKey = option && typeof option === "object"
    ? option.key ?? option.option_key
    : null;
  return String(explicitKey ?? String.fromCharCode(65 + index)).trim();
}

export function isChoiceQuestion(question) {
  return question?.question_type === "single_choice" || question?.question_type === "multiple_choice";
}

export function isMultiChoiceQuestion(question) {
  return question?.question_type === "multiple_choice";
}

function canonicalKeys(values) {
  return [...new Set((Array.isArray(values) ? values : [])
    .map((value) => String(value ?? "").trim().toLocaleUpperCase())
    .filter(Boolean))].sort();
}

/**
 * Grade only against an explicitly verified answer returned by the protected API.
 * Descriptive/numerical/matrix attempts are comparison-only, never auto-graded.
 */
export function gradePracticeAttempt(question, answer, selectedKeys = []) {
  if (!question) return { status: "unavailable", selectedKeys: [], correctKeys: [] };
  const selected = canonicalKeys(selectedKeys);

  if (!isChoiceQuestion(question)) {
    return {
      status: answer?.answer_verified || answer?.solution_verified ? "compare" : "unverified",
      selectedKeys: selected,
      correctKeys: [],
    };
  }

  if (!selected.length) return { status: "unanswered", selectedKeys: selected, correctKeys: [] };
  const correct = canonicalKeys(answer?.correct_option_keys);
  if (answer?.answer_verified !== true || !correct.length) {
    return { status: "unverified", selectedKeys: selected, correctKeys: [] };
  }

  const singleChoice = question.question_type === "single_choice";
  const isCorrect = (!singleChoice || selected.length === 1)
    && selected.length === correct.length
    && selected.every((key, index) => key === correct[index]);

  return {
    status: isCorrect ? "correct" : "incorrect",
    selectedKeys: selected,
    correctKeys: correct,
  };
}

/** Summarize the currently visible practice set without implying hidden answers are known. */
export function summarizePracticeSet(questions, checked = {}, answers = {}, selections = {}, drafts = {}, persistedAttempts = {}) {
  const summary = { total: Array.isArray(questions) ? questions.length : 0, attempted: 0, checked: 0, correct: 0, incorrect: 0, needsReview: 0, notChecked: 0 };
  for (const question of Array.isArray(questions) ? questions : []) {
    const key = String(question?.id ?? "");
    if (!key) continue;
    const selected = Array.isArray(selections[key]) && selections[key].length > 0;
    const written = Boolean(String(drafts[key] || "").trim());
    const persisted = persistedAttempts?.[key];
    const didAttempt = selected || written || Boolean(persisted);
    if (didAttempt) summary.attempted += 1;

    // The server's latest persisted outcome is authoritative. Only fall back to
    // local grading for older, unpersisted in-tab drafts/checks.
    let status = null;
    if (checked[key] && persisted?.outcome) {
      status = persisted.outcome === "needs_review" ? "compare" : persisted.outcome;
    } else if (checked[key]) {
      const options = Array.isArray(question.options) && question.options.length > 0;
      const gradeableQuestion = isChoiceQuestion(question) && !options ? { ...question, question_type: "descriptive" } : question;
      status = gradePracticeAttempt(gradeableQuestion, answers[key], selections[key] || []).status;
    } else if (persisted?.outcome) {
      status = persisted.outcome === "needs_review" ? "compare" : persisted.outcome;
    }

    if (!status || status === "unanswered") continue;
    summary.checked += 1;
    if (status === "correct") summary.correct += 1;
    else if (status === "incorrect") summary.incorrect += 1;
    else summary.needsReview += 1;
  }
  summary.notChecked = Math.max(0, summary.attempted - summary.checked);
  return summary;
}
