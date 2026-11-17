export function filterSavedQuestions(
  bookmarks,
  { query = "", subject = "all", sort = "recent", attemptFilter = "all" } = {},
) {
  return bookmarks
    .filter((item) => {
      const lastOutcome = String(item.last_attempt_outcome || "");
      const needsReview = ["incorrect", "needs_review", "unverified"].includes(
        lastOutcome,
      );
      const attemptMatch =
        attemptFilter === "all" ||
        (attemptFilter === "never" && !(Number(item.attempt_count) > 0)) ||
        (attemptFilter === "review" && needsReview) ||
        (attemptFilter === "correct" && lastOutcome === "correct");
      return (
        attemptMatch &&
        (subject === "all" || item.subject_name === subject) &&
        (!query.trim() ||
          `${item.question_text || ""} ${item.topic_name || ""} ${item.subject_name || ""} ${item.exam_year || ""} ${item.exam_type || ""} ${item.question_no || ""} ${item.paper_code || ""}`
            .toLowerCase()
            .includes(query.trim().toLowerCase()))
      );
    })
    .sort((a, b) =>
      sort === "recent"
        ? String(b.created_at || b.id).localeCompare(
            String(a.created_at || a.id),
          )
        : sort === "subject"
          ? String(a.subject_name || "").localeCompare(
              String(b.subject_name || ""),
            )
          : String(a.topic_name || "").localeCompare(
              String(b.topic_name || ""),
            ),
    );
}
