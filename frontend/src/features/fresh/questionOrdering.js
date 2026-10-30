const normalizedText = (value) => String(value ?? "").toLowerCase();

function normalizedYear(value) {
  if (value == null || String(value).trim() === "") return null;
  const numeric = Number(value);
  return Number.isInteger(numeric) ? String(numeric) : null;
}

function numericQuestion(item) {
  const digits = String(item?.question_no ?? "").match(/\d+/)?.[0];
  return digits == null ? Number.POSITIVE_INFINITY : Number(digits);
}

function paperLabel(item) {
  return String(item?.paper_code || item?.exam_type || "").trim();
}

/** Real year values only; malformed/missing years never become a visible "undefined" option. */
export function getQuestionYears(questions = []) {
  return [...new Set(questions.map((item) => normalizedYear(item?.exam_year)).filter(Boolean))]
    .sort((a, b) => Number(b) - Number(a));
}

/**
 * Filter and order the loaded question records without changing the underlying API collection.
 * Missing years are consistently kept after dated questions in either chronological order.
 */
export function filterAndSortQuestions(questions = [], { year = "all", query = "", order = "newest" } = {}) {
  const needle = normalizedText(query).trim();
  const source = questions.map((item, index) => ({ item, index }));
  const filtered = source.filter(({ item }) => {
    const matchesYear = year === "all" || normalizedYear(item?.exam_year) === normalizedYear(year);
    const searchable = [item?.question_text, item?.exam_type, item?.paper_code, item?.question_no]
      .map(normalizedText).join(" ");
    return matchesYear && (!needle || searchable.includes(needle));
  });

  const compare = (left, right) => {
    const a = left.item;
    const b = right.item;
    if (order === "imported") return left.index - right.index;

    if (order === "paper") {
      const byPaper = paperLabel(a).localeCompare(paperLabel(b), undefined, { numeric: true, sensitivity: "base" });
      if (byPaper) return byPaper;
      const byQuestion = numericQuestion(a) - numericQuestion(b);
      return Number.isNaN(byQuestion) || byQuestion === 0 ? left.index - right.index : byQuestion;
    }

    const normalizedA = normalizedYear(a?.exam_year);
    const normalizedB = normalizedYear(b?.exam_year);
    const yearA = normalizedA == null ? null : Number(normalizedA);
    const yearB = normalizedB == null ? null : Number(normalizedB);
    if (yearA == null && yearB != null) return 1;
    if (yearB == null && yearA != null) return -1;
    if (yearA != null && yearB != null && yearA !== yearB) {
      return order === "oldest" ? yearA - yearB : yearB - yearA;
    }

    const byPaper = String(a?.paper_code || "").localeCompare(String(b?.paper_code || ""), undefined, { numeric: true, sensitivity: "base" });
    if (byPaper) return byPaper;
    const byQuestion = numericQuestion(a) - numericQuestion(b);
    return Number.isNaN(byQuestion) || byQuestion === 0 ? left.index - right.index : byQuestion;
  };

  return filtered.sort(compare).map(({ item }) => item);
}
