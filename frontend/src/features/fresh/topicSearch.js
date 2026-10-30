/** Return canonical syllabus topics matching a topic-picker query. */
export function filterCanonicalTopics(topics, query = "", subjectId = "all") {
  const normalizedQuery = String(query ?? "").trim().toLocaleLowerCase();
  if (!Array.isArray(topics)) return [];

  return topics.filter((topic) => {
    if (subjectId !== "all" && String(topic.subjectId) !== String(subjectId)) {
      return false;
    }

    const searchableText = [
      topic.name,
      topic.code,
      topic.unit,
      topic.subjectName,
      topic.subjectCode,
    ]
      .filter((value) => value != null && String(value).trim() !== "")
      .map((value) => String(value).toLocaleLowerCase())
      .join(" ");

    return !normalizedQuery || searchableText.includes(normalizedQuery);
  });
}
