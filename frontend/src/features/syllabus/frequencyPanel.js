export const FREQUENCY_YEAR_OPTIONS = [3, 5];

export function hasEnoughVerifiedPapers(frequency) {
  const total = frequency?.total_papers;
  return Number.isFinite(total) && total >= 3;
}

export function getFrequencyBarWidth(topic, maximumAppearances) {
  if (!topic?.frequency_available || !Number.isFinite(topic.papers_with_topic) || topic.papers_with_topic <= 0 || maximumAppearances <= 0) {
    return null;
  }
  return Math.max(8, Math.round((topic.papers_with_topic / maximumAppearances) * 100));
}

export function getFrequencyMetricText(topic, metricIndex, years) {
  if (!topic?.frequency_available) return "Verified frequency unavailable";
  if (metricIndex === 0) {
    if (topic.papers_with_topic == null) return "Verified frequency unavailable";
    const count = Number(topic.papers_with_topic);
    return Number.isFinite(count) && count > 0
      ? `${count} verified paper ${count === 1 ? "appearance" : "appearances"}`
      : "Verified frequency unavailable";
  }
  if (topic.question_count == null) return `Question count unavailable for the last ${years} years`;
  const count = Number(topic.question_count);
  return Number.isFinite(count) && count >= 0
    ? `${count} ${count === 1 ? "question" : "questions"} in the last ${years} years`
    : `Question count unavailable for the last ${years} years`;
}

export function getFrequencyAccessibleSummary(topic, years) {
  if (!topic?.frequency_available) {
    return `${topic?.name || "Topic"}: verified PYQ frequency is unavailable for the selected ${years}-year window.`;
  }
  const papers = topic.papers_with_topic == null ? Number.NaN : Number(topic.papers_with_topic);
  const questions = topic.question_count == null ? Number.NaN : Number(topic.question_count);
  const paperText = Number.isFinite(papers) && papers > 0
    ? `${papers} verified paper ${papers === 1 ? "appearance" : "appearances"}`
    : "verified paper appearances unavailable";
  const questionText = Number.isFinite(questions) && questions >= 0
    ? `${questions} ${questions === 1 ? "question" : "questions"}`
    : "question count unavailable";
  return `${topic.name || "Topic"}: ${paperText} and ${questionText} in the last ${years} years.`;
}
