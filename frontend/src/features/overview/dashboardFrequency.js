export const DASHBOARD_SUBJECT_LIMIT = 8;

/** Retain verified signals from successful subjects when other lookups fail. */
export function summarizeDashboardFrequency(results) {
  const list = [];
  let failed = 0;
  for (const outcome of results) {
    if (outcome.status === "rejected") {
      failed += 1;
      continue;
    }
    const { subject, result } = outcome.value;
    const rawTotal = result?.total_papers;
    if (
      rawTotal == null ||
      rawTotal === "" ||
      !Number.isFinite(Number(rawTotal)) ||
      Number(rawTotal) < 0
    ) {
      failed += 1;
      continue;
    }
    const total = Number(rawTotal);
    if (total === 0) continue;
    if (!Array.isArray(result?.topics)) {
      failed += 1;
      continue;
    }
    for (const topic of result.topics) {
      const count = Number(topic?.papers_with_topic);
      if (
        topic?.frequency_available &&
        Number.isFinite(count) &&
        count > 0 &&
        count <= total
      ) {
        list.push({
          ...topic,
          subject_id: subject.id,
          subject_name: subject.name,
          total,
        });
      }
    }
  }
  list.sort(
    (a, b) =>
      Number(b.papers_with_topic) / b.total -
      Number(a.papers_with_topic) / a.total,
  );
  return { topics: list.slice(0, 3), failed, requested: results.length };
}
